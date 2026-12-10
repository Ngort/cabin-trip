"""Convert the derby's two-staff Final Countdown excerpt to Standard MIDI.

Piano MusicXML: twilingway/piano-trainer at ad544f5de3248abda6f5fcdb229340e85f7cc9d1,
local-lessons/07 The Final Countdown (урок 7)/1 Ноты и табы.musicxml.
Kit rhythm: https://supersimpledrum.com/songs/the-final-countdown-europe/practice

Usage: python3 tools/score-to-midi.py score.musicxml assets/final-countdown.mid
"""
import argparse
import struct
from pathlib import Path
from xml.etree import ElementTree

PPQ = 480
PITCH_CLASS = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
# Slots on a single 16th-note grid shared with the keyboard.
KIT = {
    36: [(0, 116), (3, 96), (6, 106), (8, 114), (11, 96), (14, 106)],
    38: [(4, 110), (12, 114)],
    42: [(slot, 79 if slot % 4 == 0 else 64) for slot in range(0, 16, 2)],
}


def variable_length(number):
    encoded = [number & 127]
    while number >= 128:
        number >>= 7
        encoded.append(128 | (number & 127))
    return bytes(reversed(encoded))


def convert(source, output):
    part = ElementTree.parse(source).getroot().find('part')
    bpm = float(part.find('.//sound[@tempo]').get('tempo'))
    micros = round(60_000_000 / bpm)
    events = [(0, bytes([0xff, 0x51, 3]) + micros.to_bytes(3, 'big'))]
    for channel, program in enumerate((62, 33, 89)):
        events.append((0, bytes([0xc0 + channel, program])))

    def note(start, duration, channel, pitch, velocity):
        events.append((start, bytes([0x90 + channel, pitch, velocity])))
        events.append((start + duration, bytes([0x80 + channel, pitch, 0])))

    bar_start = 0
    for measure in part.findall('measure'):
        cursor = last_onset = bar_end = bar_start
        for item in measure:
            if item.tag == 'attributes':
                divisions = int(item.findtext('divisions', str(PPQ)))
            if item.tag not in ('note', 'backup', 'forward'):
                continue
            duration, leftover = divmod(int(item.findtext('duration')) * PPQ, divisions)
            if leftover:
                raise ValueError('Score requires finer tick resolution')
            if item.tag == 'backup':
                cursor -= duration
                continue
            if item.tag == 'forward':
                cursor += duration
                bar_end = max(bar_end, cursor)
                continue
            if item.find('chord') is None:
                last_onset = cursor
                cursor += duration
            bar_end = max(bar_end, last_onset + duration)
            pitch = item.find('pitch')
            if pitch is None:
                continue
            number = (int(pitch.findtext('octave')) + 1) * 12 + PITCH_CLASS[pitch.findtext('step')]
            number += int(pitch.findtext('alter', '0')) - 3  # A minor to F-sharp minor
            if item.findtext('staff') == '1':
                channel, velocity = 0, 100
            elif number < 52:
                channel, velocity = 1, 84
            else:
                channel, velocity = 2, 70
            note(last_onset, duration, channel, number, velocity)
        if bar_end - bar_start != 4 * PPQ:
            raise ValueError(f"Expected four beats in measure {measure.get('number')}")
        for drum, hits in KIT.items():
            for slot, velocity in hits:
                note(bar_start + slot * PPQ // 4, PPQ // 8, 9, drum, velocity)
        bar_start = bar_end

    # Stable tick order keeps the tempo and programs first, and each release
    # ahead of a repeated pitch's next attack.
    track = bytearray()
    previous = 0
    for when, message in sorted(events, key=lambda event: event[0]):
        track.extend(variable_length(when - previous) + message)
        previous = when
    track.extend(variable_length(bar_start - previous) + bytes([0xff, 0x2f, 0]))
    output.write_bytes(b'MThd' + struct.pack('>IHHH', 6, 0, 1, PPQ)
                       + b'MTrk' + struct.pack('>I', len(track)) + track)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('musicxml', type=Path)
    parser.add_argument('midi', type=Path)
    args = parser.parse_args()
    convert(args.musicxml, args.midi)
