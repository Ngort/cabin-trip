// Original pulse and triangle-wave effects. All cue times use the race clock.
export function derbySounds() {
  const effectGain = 10 ** (6 / 20);
  let context, volume, session, arrivals;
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

  function tone(start, length, wave, pitches, level, cutoff, rasp = false, output = session, group = voices) {
    const end = Math.min(start + length, cutoff);
    if (end - start < .018) return;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = rasp ? 680 : 3100;
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(pitches[0][1], start);
    for (const [fraction, hz] of pitches.slice(1)) {
      oscillator.frequency.exponentialRampToValueAtTime(hz, start + fraction * length);
    }
    envelope.gain.setValueAtTime(.0001, start);
    envelope.gain.exponentialRampToValueAtTime(level, start + Math.min((end-start)/3, rasp ? .12 : .008));
    envelope.gain.exponentialRampToValueAtTime(.0001, end);
    oscillator.connect(filter);
    if (rasp) {
      // A fluttering sawtooth gives the breath its soft, throaty rattle.
      const flutter = context.createOscillator();
      const depth = context.createGain();
      flutter.type = 'triangle';
      flutter.frequency.setValueAtTime(16, start);
      flutter.frequency.linearRampToValueAtTime(25, end);
      depth.gain.value = 11;
      flutter.connect(depth);
      depth.connect(oscillator.frequency);
      track(flutter, start, end, [depth]);
    }
    filter.connect(envelope);
    envelope.connect(output);
    track(oscillator, start, end, [filter, envelope], group);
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
            crossing + .11, false, arrivals, arrivalVoices);
          tone(crossing, .027, 'triangle', [[0,1710],[1,1230]], .042,
            crossing + .11, false, arrivals, arrivalVoices);
        }
        for (const runner of field) {
          for (const phase of runner.phases) {
            const at = origin + phase.start / 1000;
            if (!phase.mode || at >= cutoff) continue;
            function play(offset, length, wave, pitches, level, rasp = false) {
              if (at + offset >= now) tone(at + offset, length, wave, pitches, level, cutoff, rasp);
            }
            if (phase.mode === 'confused') {
              play(0, .14, 'square', [[0,470],[.6,365],[1,390]], .085);
              play(.17, .23, 'triangle', [[0,375],[.6,515],[1,480]], .15);
            } else if (phase.mode === 'sleep') {
              for (const breath of [0, 1.7, 3.4]) {
                play(breath, .69, 'sawtooth', [[0,98],[.72,153],[1,130]], .20, true);
                play(breath + .78, .46, 'triangle', [[0,143],[.35,110],[1,83]], .17);
              }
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
