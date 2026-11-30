// The public-domain Jingle Bells chorus, played with a soft synthetic bell.
const notes = [
  [64,1],[64,1],[64,2],[64,1],[64,1],[64,2],[64,1],[67,1],[60,1.5],[62,.5],[64,4],
  [65,1],[65,1],[65,1.5],[65,.5],[65,1],[64,1],[64,1],[64,.5],[64,.5],
  [64,1],[62,1],[62,1],[64,1],[62,2],[67,2],
  [64,1],[64,1],[64,2],[64,1],[64,1],[64,2],[64,1],[67,1],[60,1.5],[62,.5],[64,4],
  [65,1],[65,1],[65,1.5],[65,.5],[65,1],[64,1],[64,1],[64,.5],[64,.5],
  [67,1],[67,1],[65,1],[62,1],[60,4],[null,6],
];

export function winterMusic() {
  let audio, timer, master;
  let noteIndex = 0, next = 0;

  function schedule() {
    if (next < audio.currentTime) next = audio.currentTime + .03;
    while (next < audio.currentTime + .22) {
      const [pitch, duration] = notes[noteIndex];
      if (pitch !== null) {
        const bell = audio.createOscillator();
        const overtone = audio.createOscillator();
        const overtoneLevel = audio.createGain();
        const envelope = audio.createGain();
        const frequency = 440 * Math.pow(2, (pitch - 69) / 12);
        bell.frequency.value = frequency;
        overtone.frequency.value = frequency * 2.01;
        overtoneLevel.gain.value = .20;
        envelope.gain.setValueAtTime(.001, next);
        envelope.gain.exponentialRampToValueAtTime(.13, next + .018);
        envelope.gain.exponentialRampToValueAtTime(.001, next + 1.2);
        bell.connect(envelope);
        overtone.connect(overtoneLevel).connect(envelope);
        envelope.connect(master);
        for (const voice of [bell, overtone]) {
          voice.start(next);
          voice.stop(next + 1.21);
        }
      }
      next += duration * .34;
      noteIndex = (noteIndex + 1) % notes.length;
    }
  }

  return {async toggle() {
    if (timer) {
      clearInterval(timer);
      timer = undefined;
      master.disconnect();
      await audio.suspend();
      return false;
    }
    audio ??= new AudioContext();
    await audio.resume();
    master = audio.createGain();
    master.gain.value = .43;
    master.connect(audio.destination);
    next = audio.currentTime + .06;
    schedule();
    timer = setInterval(schedule, 100);
    return true;
  }};
}
