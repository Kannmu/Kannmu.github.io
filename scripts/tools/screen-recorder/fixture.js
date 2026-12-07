/* Harmless original QA scene; this is never served by the published tool. */
(() => {
  if (window !== window.top) return;

  function animateScene(canvas) {
    canvas.width = 960;
    canvas.height = 540;
    const ctx = canvas.getContext('2d', { alpha: false });
    const teal = '#5de8db';
    const violet = '#a699ff';
    const panel = '#192741';
    const soft = '#9fabcb';
    function text(value, x, y, size, color, weight = 500) {
      ctx.fillStyle = color;
      ctx.font = `${weight} ${size}px system-ui, sans-serif`;
      ctx.fillText(value, x, y);
    }
    function box(x, y, width, height, radius, fill) {
      ctx.beginPath();
      ctx.roundRect(x, y, width, height, radius);
      ctx.fillStyle = fill;
      ctx.fill();
    }
    function draw(time) {
      const phase = time / 1100;
      const gradient = ctx.createLinearGradient(0, 0, 960, 540);
      gradient.addColorStop(0, '#101f3c');
      gradient.addColorStop(1, '#261f46');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 960, 540);
      box(40, 35, 44, 44, 12, teal);
      ctx.strokeStyle = '#14253f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(49, 58);
      ctx.lineTo(56, 58);
      ctx.lineTo(60, 49);
      ctx.lineTo(66, 65);
      ctx.lineTo(70, 56);
      ctx.lineTo(75, 56);
      ctx.stroke();
      text('SIGNAL DESK', 98, 56, 20, '#f2f6ff', 750);
      text('LOCAL DEMO · SYNTHETIC SCENE', 98, 76, 11, soft, 650);
      box(795, 46, 125, 29, 15, '#313756');
      box(807, 55, 10, 10, 5, teal);
      text('DEMO FEED', 825, 65, 12, '#e3e7fb', 700);
      text('A little more signal', 40, 126, 40, '#f2f6ff', 750);
      text('An animated pattern for a quick screen recording.', 42, 155, 18, soft);
      box(40, 188, 596, 255, 18, panel);
      text('WAVEFORM', 65, 223, 15, '#e0e8ff', 700);
      text('01 / MOTION TEST', 481, 222, 13, soft, 650);
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#354461';
      ctx.beginPath();
      for (let x = 68; x <= 608; x += 45) {
        ctx.moveTo(x, 249);
        ctx.lineTo(x, 408);
      }
      for (let y = 257; y <= 403; y += 36) {
        ctx.moveTo(68, y);
        ctx.lineTo(608, y);
      }
      ctx.stroke();
      const wave = x => 331 + Math.sin(x / 56 - phase * 3) * 47 + Math.sin(x / 24 + phase) * 16;
      const fade = ctx.createLinearGradient(0, 270, 0, 420);
      fade.addColorStop(0, '#5de8db64');
      fade.addColorStop(1, '#5de8db08');
      ctx.beginPath();
      ctx.moveTo(68, wave(68));
      for (let x = 69; x <= 608; x++) ctx.lineTo(x, wave(x));
      ctx.lineTo(608, 413);
      ctx.lineTo(68, 413);
      ctx.closePath();
      ctx.fillStyle = fade;
      ctx.fill();
      ctx.strokeStyle = teal;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(68, wave(68));
      for (let x = 69; x <= 608; x++) ctx.lineTo(x, wave(x));
      ctx.stroke();
      box(657, 188, 263, 255, 18, '#2e2a53');
      text('SPECTRUM', 681, 223, 15, '#e0e8ff', 700);
      const bars = [63, 94, 127, 79, 112, 137, 87, 50];
      bars.forEach((bar, index) => {
        const height = bar + Math.sin(phase * 2 + index) * 16;
        box(682 + index * 27, 395 - height, 17, height, 6, index % 3 ? violet : teal);
      });
      text('02 / COLOR TEST', 680, 423, 13, soft, 650);
      box(40, 467, 880, 39, 12, '#1a2642');
      text('CHROMIUM CAPTURE SAMPLE', 59, 492, 13, soft, 700);
      text('No personal data', 795, 492, 13, '#d6dafa');
    }
    const start = performance.now();
    draw(0);
    const animation = setInterval(() => draw(performance.now() - start), 1000 / 30);
    return () => clearInterval(animation);
  }

  function installSynthetic() {
    const { mediaDevices } = navigator;
    if (!mediaDevices || !window.MediaRecorder || !window.AudioContext) return;
    const calls = { display: [], microphone: [], videoConstraints: [], recordings: [] };
    const options = { displayError: '', microphoneError: '', systemProvided: true, holdDisplay: false, holdMicrophone: false };
    const sourceTracks = [];
    const realNow = performance.now.bind(performance);
    let clockOffset = 0;
    performance.now = () => realNow() + clockOffset;
    let releaseDisplay;
    let releaseMicrophone;
    let displayVideo;
    mediaDevices.enumerateDevices = async () => [
      { kind: 'audioinput', deviceId: 'default', label: 'Default QA input' },
      { kind: 'audioinput', deviceId: 'qa-mic', label: 'Synthetic QA microphone' },
    ];
    function own(track, onStop) {
      const stop = track.stop.bind(track);
      track.stop = () => {
        stop();
        onStop();
      };
      sourceTracks.push(track);
      return track;
    }
    async function tone(frequency) {
      const context = new AudioContext();
      const destination = context.createMediaStreamDestination();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = frequency;
      gain.gain.value = 0.18;
      oscillator.connect(gain).connect(destination);
      oscillator.start();
      await context.resume();
      own(destination.stream.getAudioTracks()[0], () => {
        if (context.state !== 'closed') void context.close();
      });
      return destination.stream;
    }
    mediaDevices.getDisplayMedia = async constraints => {
      calls.display.push(structuredClone(constraints));
      if (options.holdDisplay) {
        const gate = Promise.withResolvers();
        releaseDisplay = gate.resolve;
        await gate.promise;
      }
      if (options.displayError) throw new DOMException('QA display failure', options.displayError);
      const canvas = document.createElement('canvas');
      const dispose = animateScene(canvas);
      const stream = canvas.captureStream(30);
      displayVideo = own(stream.getVideoTracks()[0], dispose);
      const apply = displayVideo.applyConstraints.bind(displayVideo);
      const getSettings = displayVideo.getSettings.bind(displayVideo);
      displayVideo.getSettings = () => ({ ...getSettings(), displaySurface: 'browser' });
      displayVideo.applyConstraints = constraints => {
        calls.videoConstraints.push(structuredClone(constraints));
        return apply(constraints);
      };
      if (constraints.audio && options.systemProvided) {
        const system = await tone(880);
        stream.addTrack(system.getAudioTracks()[0]);
      }
      return stream;
    };
    mediaDevices.getUserMedia = async constraints => {
      calls.microphone.push(structuredClone(constraints));
      if (options.holdMicrophone) {
        const gate = Promise.withResolvers();
        releaseMicrophone = gate.resolve;
        await gate.promise;
      }
      if (options.microphoneError) throw new DOMException('QA microphone failure', options.microphoneError);
      return tone(523.25);
    };

    // Observe real calls/tracks without replacing MediaRecorder or the app's AudioContext.
    const realStart = MediaRecorder.prototype.start;
    MediaRecorder.prototype.start = function (...args) {
      const value = realStart.apply(this, args);
      const observed = {
        mimeType: this.mimeType,
        tracks: this.stream.getTracks().map(track => track.kind),
        audioBitrate: this.audioBitsPerSecond,
        videoBitrate: this.videoBitsPerSecond,
        chunks: [], events: [],
      };
      for (const name of ['start', 'pause', 'resume', 'stop', 'error']) {
        this.addEventListener(name, () => observed.events.push(name));
      }
      this.addEventListener('dataavailable', event => observed.chunks.push(event.data.size));
      calls.recordings.push(observed);
      return value;
    };

    window.__recorderQA = {
      calls,
      options,
      releaseDisplay() { releaseDisplay(); },
      releaseMicrophone() { releaseMicrophone(); },
      advanceClock(ms) { clockOffset += ms; },
      sourceStates() { return sourceTracks.map(track => track.readyState); },
      endDisplay() {
        // stop() alone does not emit ended; dispatch what a browser source loss sends.
        displayVideo.stop();
        displayVideo.dispatchEvent(new Event('ended'));
      },
    };
  }

  if (document.querySelector('[data-screen-recorder-qa-sample]')) {
    animateScene(document.querySelector('canvas'));
  } else {
    installSynthetic();
  }
})();
