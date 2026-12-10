// Original pulse and triangle-wave effects. All cue times use the race clock.
export function derbySounds() {
  const effectGain = 10 ** (6 / 20);
  let context, volume, session, arrivals;
  let breathBuffer;
  const voices = new Set();
  const arrivalVoices = new Set();

  function mute(muted) {
    if (!volume) return;
    volume.gain.setTargetAtTime(muted ? 0 : effectGain, context.currentTime, .008);
  }

  function finish() {
    if (!session) return;
    session.disconnect();
    for (const source of voices) source.stop();
    voices.clear();
    session = null;
  }

  function stop() {
    finish();
    if (!arrivals) return;
    arrivals.disconnect();
    for (const source of arrivalVoices) source.stop();
    arrivalVoices.clear();
    arrivals = null;
  }

  function tone(start, length, wave, pitches, level, cutoff, output = session, group = voices) {
    const end = Math.min(start + length, cutoff);
    if (end - start < .018) return;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 3100;
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(pitches[0][1], start);
    for (const [fraction, hz] of pitches.slice(1)) {
      oscillator.frequency.exponentialRampToValueAtTime(hz, start + fraction * length);
    }
    envelope.gain.setValueAtTime(.0001, start);
    envelope.gain.exponentialRampToValueAtTime(level, start + Math.min((end-start)/3, .008));
    envelope.gain.exponentialRampToValueAtTime(.0001, end);
    oscillator.connect(filter);
    filter.connect(envelope);
    envelope.connect(output);
    track(oscillator, start, end, [filter, envelope], group);
  }

  function makeBreath() {
    const hz = context.sampleRate;
    const buffer = context.createBuffer(1, Math.ceil(2.08 * hz), hz);
    const samples = buffer.getChannelData(0);
    const pole = frequency => 1 - Math.exp(-2 * Math.PI * frequency / hz);
    const inhale = [pole(160), pole(1200)];
    const exhale = [pole(400), pole(1600)];
    let seed = 0x341a50, low = 0, high = 0, phase = 0;
    for (let i = 0; i < samples.length; i++) {
      const t = i / hz;
      const drawingIn = t < .88;
      const u = drawingIn ? t / .88 : (t - 1.04) / 1.04;
      const band = drawingIn ? inhale : exhale;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1;
      low += band[0] * (noise - low);
      high += band[1] * (noise - high);
      if (u < 0) continue;
      const swell = Math.sin(Math.PI * u);
      phase += 2 * Math.PI * (192 + 16 * swell) / hz;
      // A quiet closed-mouth hum colors the inhale. Only air remains on the
      // longer exhale, with a smooth fade at both ends of each breath.
      const hum = drawingIn ? .068 * (Math.sin(phase) + .09 * Math.sin(2 * phase)) : 0;
      const air = (high - low) * (drawingIn ? .27 : .19);
      samples[i] = swell * swell * (hum + air);
    }
    return buffer;
  }

  function breathe(start, rate, cutoff) {
    if (start >= cutoff) return;
    breathBuffer ??= makeBreath();
    const source = context.createBufferSource();
    source.buffer = breathBuffer;
    source.playbackRate.value = rate;
    source.connect(session);
    track(source, start, Math.min(start + breathBuffer.duration / rate, cutoff), []);
  }

  function track(source, start, end, nodes, group = voices) {
    group.add(source);
    source.onended = () => {
      group.delete(source);
      source.disconnect();
      nodes.forEach(node => node.disconnect());
    };
    source.start(start);
    source.stop(end);
  }

  function start(field, elapsedNow, cutoffMs, muted) {
    stop();
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      if (!context) {
        context = new Audio();
        volume = context.createGain();
        // Leave headroom for the music when several snails sound together.
        // Individual cues stay in the linear region at their full level.
        const peaks = context.createWaveShaper();
        peaks.curve = Float32Array.from({length:2049}, (_, i) => {
          const x = i / 1024 - 1;
          const excess = Math.abs(x) - .5;
          if (excess <= 0) return x;
          return Math.sign(x) * (.5 + .27 * (1 - Math.exp(-excess / .27)));
        });
        volume.connect(peaks);
        peaks.connect(context.destination);
      }
      const bus = context.createGain();
      session = bus;
      bus.connect(volume);
      arrivals = context.createGain();
      arrivals.connect(volume);
      volume.gain.cancelScheduledValues(context.currentTime);
      volume.gain.value = muted ? 0 : effectGain;
      // Resume inside the Start gesture. Account for device wake-up latency.
      context.resume().then(() => {
        if (session !== bus) return;
        const elapsed = elapsedNow();
        const now = context.currentTime;
        const origin = now - elapsed / 1000;
        const cutoff = origin + cutoffMs / 1000;
        if (cutoff <= now) return;
        bus.gain.setValueAtTime(0, cutoff);
        // Each actual crossing gets a short, soft confirmation tick. The
        // final tick can decay just past cutoff while status sounds stop.
        for (const runner of field) {
          if (!Number.isFinite(runner.finish) || runner.finish < elapsed || runner.finish > cutoffMs) continue;
          const crossing = origin + runner.finish / 1000;
          tone(crossing, .095, 'sine', [[0,850],[.35,660],[1,570]], .13,
            crossing + .11, arrivals, arrivalVoices);
          tone(crossing, .027, 'triangle', [[0,1710],[1,1230]], .042,
            crossing + .11, arrivals, arrivalVoices);
        }
        for (const runner of field) {
          for (const phase of runner.phases) {
            const at = origin + phase.start / 1000;
            if (!phase.mode || at >= cutoff) continue;
            function play(offset, length, wave, pitches, level) {
              if (at + offset >= now) tone(at + offset, length, wave, pitches, level, cutoff);
            }
            if (phase.mode === 'confused') {
              play(0, .14, 'square', [[0,470],[.6,365],[1,390]], .085);
              play(.17, .23, 'triangle', [[0,375],[.6,515],[1,480]], .15);
            } else if (phase.mode === 'sleep') {
              if (at >= now) breathe(at, 1, cutoff);
              if (at + 2.44 >= now) breathe(at + 2.44, .96, cutoff);
            } else if (phase.mode === 'boost') {
              play(0, .07, 'square', [[0,790],[1,990]], .09);
              play(.075, .18, 'square', [[0,1190],[.28,1520],[1,1440]], .095);
            }
          }
        }
      }).catch(() => {}); // Visual markers stay available on silent devices.
    } catch { /* An unavailable audio device must not interrupt the race. */ }
  }
  return {start, stop, finish, mute};
}
