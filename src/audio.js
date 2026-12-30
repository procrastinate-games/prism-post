// One streamed track per page. Only start playback from a start/resume gesture.
// All feedback is optional, including on hosts with blocked or missing audio.
export function createAudio(store) {
  const enabled = { music: store.loadSound('music'), effects: store.loadSound('effects') };
  let track;
  let context;
  const voices = new Set();

  function stop() {
    track?.pause();
    for (const voice of voices) voice.stop();
    voices.clear();
  }

  function play(at) {
    stop();
    if (enabled.music) {
      try {
        track ??= new Audio('./audio/night-shift.mp3');
        track.volume = 0.8;
        if (track.readyState >= 1) {
          track.currentTime = at;
        } else if (at > 0) {
          track.addEventListener('loadedmetadata', () => {
            if (track && !track.paused) track.currentTime = at;
          }, { once: true });
        } else {
          track.currentTime = 0;
        }
        track.play()?.catch(() => {});
      } catch { /* Continue with effects alone. */ }
    }
    if (enabled.effects) {
      try {
        context ??= new AudioContext();
        if (context.state !== 'running') context.resume().catch(() => {});
      } catch { /* Web Audio is optional. */ }
    }
  }

  function tone(hz, endHz, duration, level, delay = 0, wave = 'sine') {
    if (!context || !enabled.effects || voices.size >= 12) return;
    const start = context.currentTime + delay;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(hz, start);
    osc.frequency.exponentialRampToValueAtTime(endHz, start + duration);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(context.destination);
    voices.add(osc);
    osc.onended = () => {
      voices.delete(osc);
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(start);
    osc.stop(start + duration);
  }

  function handle(ev) {
    switch (ev.type) {
      case 'paused':
      case 'menu':
        stop();
        break;
      case 'started':
      case 'resumed':
        play(ev.at);
        break;
      case 'rotate':
        tone(630, 185, 0.075, 0.07, 0, 'triangle');
        break;
      case 'sorted':
        if (!ev.correct) {
          tone(245, 76, 0.32, 0.13, 0, 'triangle');
        } else {
          tone(880, 915, 0.18, 0.066);
          if (ev.rainbowStarted || ev.isPrismMilestone) {
            tone(1320, 1360, 0.32, 0.055, 0.085);
            tone(1760, 1760, 0.42, 0.032, 0.17);
          }
        }
        break;
      case 'ended':
        stop();
        if (ev.reason === 'time') {
          [523, 659, 784, 1047].forEach((hz, i) => tone(hz, hz, 0.46, 0.07, i * 0.075));
        } else {
          tone(300, 160, 0.32, 0.09, 0, 'triangle');
          tone(160, 90, 0.42, 0.09, 0.18, 'triangle');
        }
        break;
    }
  }

  return {
    handle,
    stop,
    toggle(channel) {
      if (!Object.hasOwn(enabled, channel)) return;
      enabled[channel] = !enabled[channel];
      store.saveSound(channel, enabled[channel]);
    },
    settings: () => ({ ...enabled }),
    status: () => ({
      ...enabled, playing: !!track && !track.paused, position: track?.currentTime ?? 0,
      ready: track?.readyState ?? 0, context: context?.state, voices: voices.size,
    }),
  };
}
