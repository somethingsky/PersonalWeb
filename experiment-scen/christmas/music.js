export const bandCount = 16;
export const silence = {bass: 0, mids: 0, treble: 0, pulse: 0, playing: false, bands: new Float32Array(bandCount)};

export function winterMusic(media) {
  let context, gain, analyser, spectrum, overviewBands, rainbowBands;
  let bassAverage = 0;
  let advancing = false;
  const levels = {...silence, bands: new Float32Array(bandCount)};
  media.volume = .68;
  media.addEventListener('playing', () => { advancing = true; });
  for (const event of ['waiting', 'pause', 'ended', 'emptied', 'error']) {
    media.addEventListener(event, () => { advancing = false; });
  }

  function connect() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext || context) return;
    context = new AudioContext();
    analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    analyser.minDecibels = -77;
    analyser.maxDecibels = -22;
    analyser.smoothingTimeConstant = .56;
    const hzPerBin = context.sampleRate / analyser.fftSize;
    function binRange(low, high) {
      const start = Math.min(analyser.frequencyBinCount - 1, Math.ceil(low / hzPerBin));
      const end = Math.min(analyser.frequencyBinCount, Math.ceil(high / hzPerBin));
      return [start, Math.max(start + 1, end)];
    }
    overviewBands = [[48, 190], [190, 1850], [1850, 7200]].map(([low, high]) => binRange(low, high));
    // Logarithmic spacing gives audible bass and midrange their own bars on the spiral.
    const edge = index => 64 * (9600 / 64) ** (index / bandCount);
    rainbowBands = Array.from({length: bandCount}, (_, index) => binRange(edge(index), edge(index + 1)));
    spectrum = new Uint8Array(analyser.frequencyBinCount);
    context.createMediaElementSource(media).connect(analyser);
    gain=context.createGain();
    analyser.connect(gain).connect(context.destination);
  }

  function energy([start, end]) {
    let sum = 0;
    for (let index = start; index < end; index++) sum += spectrum[index] * spectrum[index];
    return Math.sqrt(sum / Math.max(1, end - start)) / 255;
  }

  function ease(from, to, rate, delta) {
    return from + (to - from) * (1 - Math.exp(-rate * delta));
  }

  return {
    // Prime the media in the original gesture. Keep the output silent until
    // the star blooms, then seek to the beginning before opening the gain.
    prepare() {
      try { connect(); } catch { return; }
      if (!gain) { media.preload='auto'; return; }
      gain.gain.value=0;
      this.play().catch(()=>{});
    },
    async reveal() {
      if (gain) {
        if (media.readyState && media.currentTime>0) media.currentTime=0;
        gain.gain.setTargetAtTime(1,context.currentTime,.035);
      }
      if (media.paused || (context && context.state!=='running')) await this.play();
    },
    async play() {
      connect();
      if (media.error) media.load();
      // Both calls stay in the click gesture, including on browsers that gate Web Audio.
      const resume = context?.resume();
      try {
        await Promise.all([media.play(), resume]);
      } catch (error) {
        if (error.name !== 'AbortError') media.pause();
        throw error;
      }
    },
    sample(delta) {
      let bass = 0, mids = 0, treble = 0;
      levels.playing = advancing && !media.paused && !media.seeking && !media.muted && media.volume > 0 &&
        media.readyState >= 2 && (!context || context.state === 'running');
      const canSample = levels.playing && analyser;
      if (canSample) {
        analyser.getByteFrequencyData(spectrum);
        bass = energy(overviewBands[0]);
        mids = energy(overviewBands[1]);
        treble = energy(overviewBands[2]);
      }
      for (let index = 0; index < bandCount; index++) {
        const previous = levels.bands[index];
        const next = canSample ? energy(rainbowBands[index]) : 0;
        levels.bands[index] = ease(previous, next, next > previous ? 21 : 8, delta);
      }
      bassAverage = ease(bassAverage, bass, 2.8, delta);
      const onset = Math.min(1, Math.max(0, (bass - bassAverage - .035) * 4.2));
      levels.bass = ease(levels.bass, bass, bass > levels.bass ? 14 : 5, delta);
      levels.mids = ease(levels.mids, mids, 8, delta);
      levels.treble = ease(levels.treble, treble, 10, delta);
      levels.pulse = ease(levels.pulse, onset, onset > levels.pulse ? 19 : 5.5, delta);
      return levels;
    },
  };
}
