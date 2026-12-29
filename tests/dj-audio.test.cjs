const test = require('node:test');
const assert = require('node:assert/strict');

class FakeParam {
  constructor(value) {
    this.value = value || 0;
  }

  setValueAtTime(value) {
    this.value = value;
  }

  exponentialRampToValueAtTime(value) {
    this.value = value;
  }

  setTargetAtTime(value) {
    this.value = value;
  }
}

class FakeNode {
  constructor() {
    this.gain = new FakeParam(1);
    this.frequency = new FakeParam(440);
    this.detune = new FakeParam(0);
    this.delayTime = new FakeParam(0);
    this.Q = new FakeParam(1);
    this.threshold = new FakeParam(0);
    this.knee = new FakeParam(0);
    this.ratio = new FakeParam(1);
    this.attack = new FakeParam(0);
    this.release = new FakeParam(0);
  }

  connect() {
    return this;
  }

  start() {}

  stop() {}
}

class FakeAudioContext {
  constructor() {
    this.currentTime = 0;
    this.state = 'running';
    this.sampleRate = 44100;
    this.destination = new FakeNode();
  }

  createGain() {
    return new FakeNode();
  }

  createDynamicsCompressor() {
    return new FakeNode();
  }

  createDelay() {
    return new FakeNode();
  }

  createBufferSource() {
    return new FakeNode();
  }

  createOscillator() {
    return new FakeNode();
  }

  createBiquadFilter() {
    return new FakeNode();
  }

  createBuffer(channels, length) {
    const data = new Float32Array(length);
    return { getChannelData: () => data };
  }

  decodeAudioData(data) {
    return Promise.resolve({ data });
  }

  resume() {
    this.state = 'running';
    return Promise.resolve();
  }

  close() {
    this.state = 'closed';
    return Promise.resolve();
  }
}

global.AudioContext = FakeAudioContext;
require('../dj/audio.js');

function createEngine(t) {
  const engine = new global.DJAudioEngine();
  t.after(() => engine.destroy());
  return engine;
}

test('le moteur démarre et joue tous les pads synthétisés', async (t) => {
  const engine = createEngine(t);
  await engine.ensureStarted();
  for (const padId of ['kick', 'snare', 'hat', 'bass', 'chord', 'lead']) {
    assert.equal(await engine.triggerPad(padId), true, padId);
  }
  assert.equal(engine.context.state, 'running');
});

test('un loop enregistre les pads et repart en lecture', async (t) => {
  const engine = createEngine(t);
  await engine.ensureStarted();
  await engine.startRecording('A');
  await engine.triggerPad('kick');
  await engine.triggerPad('kick');
  await engine.triggerPad('lead');
  engine.finishRecording('A');
  const loop = engine.getLoopState('A');
  assert.equal(loop.recording, false);
  assert.equal(loop.playing, true);
  assert.equal(loop.events.length, 2);
  assert.deepEqual(engine.getActiveLoops(), ['A']);
  engine.scheduleStep(loop.events[0].step, 0);
  engine.toggleLoop('A');
  assert.equal(engine.getLoopState('A').playing, false);
});

test('un son importé occupe un pad utilisateur et peut être joué', async (t) => {
  const engine = createEngine(t);
  await engine.ensureStarted();
  const file = { name: 'ma-mix.wav', arrayBuffer: async () => new ArrayBuffer(8) };
  const imported = await engine.importFiles([file]);
  assert.equal(imported[0].slot, 0);
  assert.equal(engine.getUserSound(0).name, 'ma-mix.wav');
  assert.equal(await engine.triggerPad('user1'), true);
  engine.removeUserSound(0);
  assert.equal(engine.getUserSound(0), null);
  assert.equal(await engine.triggerPad('user1'), false);
});

test('le mixeur, le tempo et le mute restent pilotables', async (t) => {
  const engine = createEngine(t);
  await engine.ensureStarted();
  engine.setBusVolume('drums', 35);
  engine.setMasterVolume(60);
  engine.setBpm(128);
  engine.setMuted(true);
  assert.equal(engine.bpm, 128);
  assert.equal(engine.muted, true);
  assert.equal(engine.buses.drums.gain.value, 0.35);
});
