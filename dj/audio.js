(function (root) {
  class DJAudioEngine {
    constructor(options) {
      const settings = options || {};
      this.onStateChange = settings.onStateChange || function () {};
      this.context = null;
      this.master = null;
      this.buses = {};
      this.noiseBuffer = null;
      this.delay = null;
      this.schedulerTimer = null;
      this.bpm = 100;
      this.stepDuration = 60 / this.bpm / 4;
      this.loopSteps = 32;
      this.startTime = 0;
      this.nextStepTime = 0;
      this.absoluteStep = 0;
      this.masterVolume = 0.8;
      this.muted = false;
      this.recording = null;
      this.loops = {
        A: { events: [], playing: false },
        B: { events: [], playing: false }
      };
      this.userSounds = [null, null, null, null];
    }

    async ensureStarted() {
      if (!this.context) this.createContext();
      if (this.context.state === 'suspended') await this.context.resume();
      return this.context;
    }

    createContext() {
      const AudioContextClass = root.AudioContext || root.webkitAudioContext;
      if (!AudioContextClass) throw new Error('Web Audio n’est pas disponible sur ce navigateur.');
      const context = new AudioContextClass();
      this.context = context;
      this.master = context.createGain();
      this.master.gain.value = this.muted ? 0 : this.masterVolume;
      const compressor = context.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.knee.value = 18;
      compressor.ratio.value = 5;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.2;
      this.master.connect(compressor);
      compressor.connect(context.destination);
      this.buses.drums = this.createBus(0.9);
      this.buses.bass = this.createBus(0.75);
      this.buses.chords = this.createBus(0.65);
      this.buses.lead = this.createBus(0.7);
      this.buses.user = this.createBus(0.85);
      this.delay = context.createDelay(1);
      this.delay.delayTime.value = this.stepDuration * 3;
      const feedback = context.createGain();
      feedback.gain.value = 0.28;
      const wet = context.createGain();
      wet.gain.value = 0.22;
      this.delay.connect(feedback);
      feedback.connect(this.delay);
      this.delay.connect(wet);
      wet.connect(this.master);
      this.noiseBuffer = this.createNoiseBuffer();
      this.startTime = context.currentTime + 0.08;
      this.nextStepTime = this.startTime;
      this.absoluteStep = 0;
      this.schedulerTimer = setInterval(() => this.scheduler(), 25);
      this.scheduler();
    }

    createBus(volume) {
      const bus = this.context.createGain();
      bus.gain.value = volume;
      bus.connect(this.master);
      return bus;
    }

    createNoiseBuffer() {
      const length = this.context.sampleRate;
      const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
      return buffer;
    }

    setBusVolume(name, value) {
      const bus = this.buses[name];
      if (!bus || !this.context) return;
      const volume = Math.max(0, Math.min(1, Number(value) / 100));
      bus.gain.setTargetAtTime(volume, this.context.currentTime, 0.02);
    }

    setMasterVolume(value) {
      this.masterVolume = Math.max(0, Math.min(1, Number(value) / 100));
      if (this.master && !this.muted) this.master.gain.setTargetAtTime(this.masterVolume, this.context.currentTime, 0.02);
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      if (this.master && this.context) this.master.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume, this.context.currentTime, 0.02);
      this.emit();
    }

    setBpm(value) {
      const nextBpm = Math.max(70, Math.min(160, Math.round(Number(value))));
      if (this.recording) return;
      if (!this.context) {
        this.bpm = nextBpm;
        this.stepDuration = 60 / this.bpm / 4;
        this.emit();
        return;
      }
      const now = this.context.currentTime;
      const currentStep = this.getAbsoluteStep();
      this.bpm = nextBpm;
      this.stepDuration = 60 / this.bpm / 4;
      this.startTime = now - currentStep * this.stepDuration;
      this.absoluteStep = currentStep + 1;
      this.nextStepTime = now + 0.04;
      if (this.delay) this.delay.delayTime.setTargetAtTime(this.stepDuration * 3, now, 0.02);
      this.emit();
    }

    getAbsoluteStep() {
      if (!this.context) return 0;
      return Math.max(0, Math.floor((this.context.currentTime - this.startTime) / this.stepDuration));
    }

    getPlayheadStep() {
      return this.normalizeStep(this.getAbsoluteStep());
    }

    normalizeStep(step) {
      return ((Math.round(step) % this.loopSteps) + this.loopSteps) % this.loopSteps;
    }

    scheduler() {
      if (!this.context || this.context.state !== 'running') return;
      const now = this.context.currentTime;
      if (this.nextStepTime < now - 0.5) {
        const currentStep = this.getAbsoluteStep();
        this.absoluteStep = currentStep + 1;
        this.nextStepTime = this.startTime + (currentStep + 1) * this.stepDuration;
      }
      while (this.nextStepTime < now + 0.12) {
        const step = this.normalizeStep(this.absoluteStep);
        this.scheduleStep(step, this.nextStepTime);
        this.absoluteStep += 1;
        this.nextStepTime += this.stepDuration;
      }
    }

    scheduleStep(step, time) {
      ['A', 'B'].forEach((slot) => {
        const loop = this.loops[slot];
        if (!loop.playing) return;
        loop.events.forEach((event) => {
          if (event.step === step) this.playPad(event.padId, time, 'loop', step);
        });
      });
    }

    async triggerPad(padId, source) {
      await this.ensureStarted();
      const step = this.getPlayheadStep();
      const played = this.playPad(padId, this.context.currentTime + 0.005, source || 'manual', step);
      if (played && (source || 'manual') === 'manual' && this.recording) this.recordPad(padId, step);
      return played;
    }

    playPad(padId, time, source, step) {
      if (!this.context) return false;
      if (padId.indexOf('user') === 0) {
        const slot = Number(padId.replace('user', '')) - 1;
        const sound = this.userSounds[slot];
        if (!sound) return false;
        const sourceNode = this.context.createBufferSource();
        const gain = this.context.createGain();
        sourceNode.buffer = sound.buffer;
        gain.gain.value = 0.9;
        sourceNode.connect(gain);
        gain.connect(this.buses.user);
        sourceNode.start(time);
        return true;
      }
      if (padId === 'kick') this.playKick(time);
      else if (padId === 'snare') this.playSnare(time);
      else if (padId === 'hat') this.playHat(time);
      else if (padId === 'bass') this.playBass(step || 0, time);
      else if (padId === 'chord') this.playChord(step || 0, time);
      else if (padId === 'lead') this.playLead(step || 0, time);
      else return false;
      return true;
    }

    recordPad(padId, step) {
      if (!this.recording) return;
      const key = `${step}:${padId}`;
      if (this.recording.keys.has(key)) return;
      this.recording.keys.add(key);
      this.recording.events.push({ padId, step });
    }

    async startRecording(slot) {
      await this.ensureStarted();
      if (!this.loops[slot]) throw new Error('Loop inconnu.');
      if (this.recording) throw new Error('Un loop est déjà en enregistrement.');
      this.recording = { slot, keys: new Set(), events: [], timeout: null };
      const duration = this.loopSteps * this.stepDuration;
      this.recording.timeout = setTimeout(() => this.finishRecording(slot), duration * 1000);
      this.emit();
    }

    finishRecording(slot) {
      if (!this.recording || this.recording.slot !== slot) return;
      clearTimeout(this.recording.timeout);
      const events = this.normalizeEvents(this.recording.events);
      this.recording = null;
      this.loops[slot].events = events;
      this.loops[slot].playing = events.length > 0;
      this.emit();
    }

    cancelRecording() {
      if (!this.recording) return;
      clearTimeout(this.recording.timeout);
      this.recording = null;
      this.emit();
    }

    toggleLoop(slot) {
      const loop = this.loops[slot];
      if (!loop || (this.recording && this.recording.slot === slot) || loop.events.length === 0) return;
      loop.playing = !loop.playing;
      this.emit();
    }

    clearLoop(slot) {
      if (!this.loops[slot]) return;
      if (this.recording && this.recording.slot === slot) this.cancelRecording();
      this.loops[slot].events = [];
      this.loops[slot].playing = false;
      this.emit();
    }

    getLoopState(slot) {
      const loop = this.loops[slot];
      return {
        events: loop.events.map((event) => ({ ...event })),
        playing: loop.playing,
        recording: Boolean(this.recording && this.recording.slot === slot)
      };
    }

    getActiveLoops() {
      return ['A', 'B'].filter((slot) => this.loops[slot].playing && this.loops[slot].events.length > 0);
    }

    async importFiles(files, preferredSlot) {
      await this.ensureStarted();
      const imported = [];
      let target = Number.isInteger(preferredSlot) ? preferredSlot : null;
      for (const file of files) {
        let index = target;
        if (index === null || index < 0 || index >= this.userSounds.length) index = this.userSounds.findIndex((sound) => !sound);
        if (index < 0) break;
        try {
          const data = await file.arrayBuffer();
          const buffer = await this.context.decodeAudioData(data);
          this.userSounds[index] = { buffer, name: file.name };
          imported.push({ slot: index, name: file.name });
        } catch (error) {
          throw new Error(`Impossible de lire ${file.name}. Essaie un format audio pris en charge.`);
        }
        target = null;
      }
      this.emit();
      return imported;
    }

    removeUserSound(slot) {
      if (slot < 0 || slot >= this.userSounds.length) return;
      this.userSounds[slot] = null;
      this.emit();
    }

    getUserSound(slot) {
      const sound = this.userSounds[slot];
      return sound ? { name: sound.name } : null;
    }

    getState() {
      return {
        bpm: this.bpm,
        muted: this.muted,
        recordingSlot: this.recording ? this.recording.slot : null,
        loops: { A: this.getLoopState('A'), B: this.getLoopState('B') },
        userSounds: this.userSounds.map((sound, slot) => sound ? { slot, name: sound.name } : null)
      };
    }

    normalizeEvents(events) {
      const validPadIds = new Set(['kick', 'snare', 'hat', 'bass', 'chord', 'lead', 'user1', 'user2', 'user3', 'user4']);
      const unique = new Map();
      events.forEach((event) => {
        if (!event || !validPadIds.has(event.padId) || !Number.isFinite(event.step)) return;
        const step = this.normalizeStep(event.step);
        const key = `${step}:${event.padId}`;
        if (!unique.has(key)) unique.set(key, { padId: event.padId, step });
      });
      return [...unique.values()].sort((a, b) => a.step - b.step || a.padId.localeCompare(b.padId));
    }

    emit() {
      this.onStateChange(this.getState());
    }

    midiToFrequency(note) {
      return 440 * Math.pow(2, (note - 69) / 12);
    }

    makeTone(time, note, options) {
      const settings = options || {};
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      const attack = settings.attack || 0.01;
      const decay = settings.decay || 0.3;
      const peak = settings.peak || 0.1;
      oscillator.type = settings.type || 'sine';
      oscillator.frequency.setValueAtTime(this.midiToFrequency(note), time);
      if (settings.detune) oscillator.detune.value = settings.detune;
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(peak, time + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + attack + decay);
      oscillator.connect(gain);
      gain.connect(settings.destination || this.master);
      if (settings.delaySend && this.delay) {
        const send = this.context.createGain();
        send.gain.value = settings.delaySend;
        gain.connect(send);
        send.connect(this.delay);
      }
      oscillator.start(time);
      oscillator.stop(time + attack + decay + 0.05);
    }

    playKick(time) {
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(150, time);
      oscillator.frequency.exponentialRampToValueAtTime(45, time + 0.12);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(0.75, time + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.35);
      oscillator.connect(gain);
      gain.connect(this.buses.drums);
      oscillator.start(time);
      oscillator.stop(time + 0.4);
    }

    playSnare(time) {
      const source = this.context.createBufferSource();
      const filter = this.context.createBiquadFilter();
      const gain = this.context.createGain();
      source.buffer = this.noiseBuffer;
      filter.type = 'bandpass';
      filter.frequency.value = 1800;
      filter.Q.value = 0.8;
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(0.22, time + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.2);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.buses.drums);
      source.start(time);
      source.stop(time + 0.25);
      this.makeTone(time, 50, { type: 'triangle', peak: 0.08, attack: 0.002, decay: 0.1, destination: this.buses.drums });
    }

    playHat(time) {
      const source = this.context.createBufferSource();
      const filter = this.context.createBiquadFilter();
      const gain = this.context.createGain();
      source.buffer = this.noiseBuffer;
      filter.type = 'highpass';
      filter.frequency.value = 7000;
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(0.09, time + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.07);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.buses.drums);
      source.start(time);
      source.stop(time + 0.1);
    }

    playBass(step, time) {
      const notes = [36, 36, 43, 41];
      const note = notes[Math.floor(step / 4) % notes.length];
      this.makeTone(time, note, { type: 'triangle', peak: 0.24, attack: 0.01, decay: 0.32, destination: this.buses.bass });
      this.makeTone(time, note + 12, { type: 'sine', peak: 0.06, attack: 0.01, decay: 0.2, destination: this.buses.bass });
    }

    playChord(step, time) {
      const chords = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]];
      const chord = chords[Math.floor(step / 16) % chords.length];
      chord.forEach((note, index) => {
        this.makeTone(time, note, { type: 'triangle', peak: 0.045, attack: 0.025, decay: 0.7, destination: this.buses.chords, delaySend: 0.08, detune: index * 2 - 2 });
      });
    }

    playLead(step, time) {
      const scale = [72, 74, 76, 79, 81, 84, 79, 76];
      const note = scale[Math.floor(step / 2) % scale.length];
      this.makeTone(time, note, { type: 'sine', peak: 0.13, attack: 0.005, decay: 0.3, destination: this.buses.lead, delaySend: 0.25 });
      this.makeTone(time, note + 12, { type: 'triangle', peak: 0.035, attack: 0.005, decay: 0.18, destination: this.buses.lead });
    }

    destroy() {
      if (this.schedulerTimer) clearInterval(this.schedulerTimer);
      if (this.recording) clearTimeout(this.recording.timeout);
      if (this.context) this.context.close();
    }
  }

  root.DJAudioEngine = DJAudioEngine;
})(typeof window !== 'undefined' ? window : globalThis);
