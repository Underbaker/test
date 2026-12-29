(function () {
  const logic = window.DJLogic;
  const STORAGE_KEY = 'pulse-dj-career-v1';
  const GIG_DURATION = 45;
  const $ = (id) => document.getElementById(id);
  const elements = {
    djView: $('djView'),
    gigsView: $('gigsView'),
    careerTitle: $('careerTitle'),
    careerSubtitle: $('careerSubtitle'),
    hypeValue: $('hypeValue'),
    careerProgress: $('careerProgress'),
    careerGigsButton: $('careerGigsButton'),
    audioButton: $('audioButton'),
    audioStatus: $('audioStatus'),
    bpmSlider: $('bpmSlider'),
    bpmValue: $('bpmValue'),
    muteButton: $('muteButton'),
    padGrid: $('padGrid'),
    padsPanel: $('padsPanel'),
    importButton: $('importButton'),
    fileInput: $('fileInput'),
    loopList: $('loopList'),
    mixerList: $('mixerList'),
    masterVolume: $('masterVolume'),
    masterValue: $('masterValue'),
    gigList: $('gigList'),
    gigBanner: $('gigBanner'),
    gigBannerName: $('gigBannerName'),
    gigClock: $('gigClock'),
    gigObjective: $('gigObjective'),
    endGigButton: $('endGigButton'),
    resultModal: $('resultModal'),
    resultEyebrow: $('resultEyebrow'),
    resultTitle: $('resultTitle'),
    resultMessage: $('resultMessage'),
    resultRequirements: $('resultRequirements'),
    retryGigButton: $('retryGigButton'),
    closeResultButton: $('closeResultButton'),
    toast: $('toast')
  };

  let career = loadCareer();
  let activeGig = null;
  let resultGigIndex = 0;
  let preferredSlot = null;
  let toastTimer = null;

  const engine = new window.DJAudioEngine({
    onStateChange: handleEngineState
  });

  function loadCareer() {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      return stored ? logic.sanitizeCareer(JSON.parse(stored)) : logic.createInitialCareer();
    } catch (error) {
      return logic.createInitialCareer();
    }
  }

  function saveCareer() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(career));
    } catch (error) {
      return;
    }
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[character]);
  }

  function showToast(message) {
    window.clearTimeout(toastTimer);
    elements.toast.textContent = message;
    elements.toast.classList.add('visible');
    toastTimer = window.setTimeout(() => elements.toast.classList.remove('visible'), 3200);
  }

  function setView(view) {
    if (activeGig && view === 'gigs') return;
    elements.djView.hidden = view !== 'dj';
    elements.gigsView.hidden = view !== 'gigs';
    document.querySelectorAll('.nav-button').forEach((button) => {
      button.classList.toggle('active', button.dataset.view === view);
    });
    if (view === 'gigs') renderGigs();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderCareer() {
    const complete = logic.isCareerComplete(career);
    const gig = logic.GIGS[career.unlockedGig] || logic.GIGS[logic.GIGS.length - 1];
    elements.careerTitle.textContent = complete ? 'Festival principal conquis' : gig.name;
    elements.careerSubtitle.textContent = complete
      ? 'Tu as fait le tour de la scène. Continue à improviser.'
      : gig.subtitle;
    elements.hypeValue.textContent = String(career.totalHype);
    elements.careerProgress.style.width = `${(career.completedGigs.length / logic.GIGS.length) * 100}%`;
  }

  function renderTransport() {
    const audioActive = Boolean(engine.context && engine.context.state === 'running');
    elements.bpmSlider.value = String(engine.bpm);
    elements.bpmValue.textContent = String(engine.bpm);
    elements.bpmSlider.disabled = Boolean(engine.recording);
    elements.audioStatus.textContent = audioActive ? 'Audio activé' : 'Audio en pause';
    elements.audioStatus.classList.toggle('active', audioActive);
    elements.audioButton.textContent = audioActive ? '✓ Audio activé' : '▶ Démarrer le son';
    elements.muteButton.textContent = engine.muted ? '×' : '♪';
    elements.muteButton.classList.toggle('muted', engine.muted);
    elements.muteButton.setAttribute('aria-label', engine.muted ? 'Activer le son' : 'Couper le son');
  }

  function renderPads() {
    elements.padGrid.innerHTML = logic.PAD_DEFINITIONS.map((pad) => {
      const sound = pad.group === 'user' ? engine.getUserSound(pad.userSlot) : null;
      const name = sound ? sound.name : pad.name;
      const hint = sound ? 'Touche pour jouer' : pad.group === 'user' ? 'Touche pour importer' : pad.hint;
      const symbol = sound ? '♪' : pad.symbol;
      const action = pad.group === 'user' && !sound ? `Importer ${pad.name}` : `Jouer ${name}`;
      const removeButton = sound
        ? `<button class="pad-remove" type="button" data-remove-slot="${pad.userSlot}" aria-label="Retirer ${escapeHtml(sound.name)}">×</button>`
        : '';
      return `<div class="pad-wrap">
        <button class="pad" type="button" data-pad="${pad.id}" style="--pad-color:${pad.color}" aria-label="${escapeHtml(action)}">
          <span class="pad-symbol" aria-hidden="true">${symbol}</span>
          <span><span class="pad-name">${escapeHtml(name)}</span><span class="pad-hint">${escapeHtml(hint)}</span></span>
        </button>
        ${removeButton}
      </div>`;
    }).join('');
  }

  function renderLoopStation() {
    elements.loopList.innerHTML = ['A', 'B'].map((slot) => {
      const loop = engine.getLoopState(slot);
      const isRecording = loop.recording;
      const status = isRecording ? '● Enregistrement' : loop.playing ? '● En lecture' : loop.events.length ? 'Prêt à jouer' : 'Vide';
      const statusClass = isRecording ? 'recording' : loop.playing ? 'playing' : '';
      const eventLabel = loop.events.length
        ? `${loop.events.length} événement${loop.events.length > 1 ? 's' : ''} · ${loop.events.slice(0, 4).map((event) => logic.getLoopStepLabel(event.step)).join(' · ')}`
        : 'Joue des pads pendant l’enregistrement';
      const otherRecording = Boolean(engine.recording && !isRecording);
      return `<article class="loop-card${isRecording ? ' recording' : ''}">
        <div class="loop-card-top">
          <div class="loop-name"><span class="loop-letter">${slot}</span>Loop ${slot}</div>
          <span class="loop-status ${statusClass}">${status}</span>
        </div>
        <p class="loop-meta">${eventLabel}</p>
        <div class="loop-actions">
          <button class="secondary-button record-button" type="button" data-loop-action="record" data-slot="${slot}" ${otherRecording || isRecording ? 'disabled' : ''}>${isRecording ? '● REC...' : '● REC'}</button>
          <button class="secondary-button" type="button" data-loop-action="play" data-slot="${slot}" ${!loop.events.length || isRecording ? 'disabled' : ''}>${loop.playing ? '■ Stop' : '▶ Play'}</button>
          <button class="secondary-button" type="button" data-loop-action="clear" data-slot="${slot}" ${!loop.events.length && !isRecording ? 'disabled' : ''}>Effacer</button>
        </div>
      </article>`;
    }).join('');
  }

  function renderMixer() {
    const channels = [
      { id: 'drums', label: 'Rythmes', value: 90 },
      { id: 'bass', label: 'Basse', value: 75 },
      { id: 'chords', label: 'Harmonies', value: 65 },
      { id: 'lead', label: 'Lead', value: 70 },
      { id: 'user', label: 'Imports', value: 85 }
    ];
    elements.mixerList.innerHTML = channels.map((channel) => `<div class="mixer-row">
      <label for="bus-${channel.id}">${channel.label}</label>
      <input id="bus-${channel.id}" data-bus="${channel.id}" type="range" min="0" max="100" value="${channel.value}" step="1">
      <output id="bus-${channel.id}-value" for="bus-${channel.id}">${channel.value}</output>
    </div>`).join('');
  }

  function handleEngineState() {
    renderTransport();
    renderPads();
    renderLoopStation();
    if (activeGig) renderGigHud();
  }

  async function ensureAudio() {
    try {
      await engine.ensureStarted();
      renderTransport();
      return true;
    } catch (error) {
      showToast(error.message || 'Impossible de démarrer l’audio.');
      return false;
    }
  }

  function animatePad(padId) {
    const pad = elements.padGrid.querySelector(`[data-pad="${padId}"]`);
    if (!pad) return;
    pad.classList.add('playing');
    window.setTimeout(() => pad.classList.remove('playing'), 150);
  }

  async function playPad(padId) {
    const pad = logic.PAD_DEFINITIONS.find((definition) => definition.id === padId);
    if (!pad) return;
    if (pad.group === 'user' && !engine.getUserSound(pad.userSlot)) {
      preferredSlot = pad.userSlot;
      elements.fileInput.value = '';
      elements.fileInput.click();
      return;
    }
    if (!await ensureAudio()) return;
    const played = await engine.triggerPad(padId, 'manual');
    if (!played) {
      showToast('Importe d’abord un fichier audio dans ce pad.');
      return;
    }
    animatePad(padId);
    if (activeGig) {
      activeGig.padIds.add(padId);
      if (pad.group === 'user') activeGig.importedPadIds.add(padId);
      renderGigHud();
    }
  }

  function renderGigs() {
    elements.gigList.innerHTML = logic.GIGS.map((gig, index) => {
      const status = logic.getGigStatus(career, index);
      const stateLabel = status === 'completed' ? 'Validé' : status === 'available' ? 'Disponible' : 'Verrouillé';
      const actionLabel = status === 'locked' ? 'Verrouillé' : status === 'completed' ? 'Rejouer le set' : 'Jouer le set';
      const bestScore = career.bestScores[index] ? ` · Record ${career.bestScores[index]}` : '';
      const requirements = logic.getGigRequirements(gig).map((requirement) => `<span class="requirement-chip">${escapeHtml(requirement.label)}</span>`).join('');
      return `<article class="gig-card ${status}" style="--gig-color:${gig.color}">
        <div class="gig-card-top">
          <div><span class="gig-number">GIG ${String(index + 1).padStart(2, '0')}</span><h3>${escapeHtml(gig.name)}</h3></div>
          <span class="gig-state">${stateLabel}</span>
        </div>
        <p>${escapeHtml(gig.subtitle)}</p>
        <div class="gig-requirements">${requirements}</div>
        <div class="gig-card-footer">
          <span class="gig-reward">+${gig.reward} hype${bestScore}</span>
          <button class="${status === 'available' ? 'primary-button' : 'secondary-button'}" type="button" data-gig="${index}" ${status === 'locked' ? 'disabled' : ''}>${actionLabel}</button>
        </div>
      </article>`;
    }).join('');
  }

  function currentGigSession() {
    if (!activeGig) return null;
    return {
      padIds: [...activeGig.padIds],
      importedPadIds: [...activeGig.importedPadIds],
      loops: engine.getActiveLoops(),
      mixerMoves: activeGig.mixerMoves
    };
  }

  function renderGigHud(remaining) {
    if (!activeGig) return;
    const gig = logic.GIGS[activeGig.gigIndex];
    const evaluation = logic.evaluateGig(gig, currentGigSession());
    const timeLeft = remaining === undefined ? activeGig.duration - (Date.now() - activeGig.startedAt) / 1000 : remaining;
    elements.gigBannerName.textContent = gig.name;
    elements.gigClock.textContent = logic.formatSeconds(timeLeft);
    elements.gigObjective.innerHTML = evaluation.requirements.map((requirement) => `<span class="objective-chip${requirement.met ? ' met' : ''}">${requirement.met ? '✓' : '○'} ${escapeHtml(requirement.label)} · ${requirement.value}/${requirement.target}</span>`).join('');
  }

  async function startGig(gigIndex) {
    if (activeGig || logic.getGigStatus(career, gigIndex) === 'locked') return;
    if (!await ensureAudio()) return;
    activeGig = {
      gigIndex,
      padIds: new Set(),
      importedPadIds: new Set(),
      mixerMoves: 0,
      startedAt: Date.now(),
      duration: GIG_DURATION,
      timer: null
    };
    activeGig.timer = window.setInterval(() => {
      if (!activeGig) return;
      const remaining = activeGig.duration - (Date.now() - activeGig.startedAt) / 1000;
      if (remaining <= 0) endGig();
      else renderGigHud(remaining);
    }, 250);
    elements.gigBanner.hidden = false;
    document.querySelectorAll('.nav-button').forEach((button) => {
      button.disabled = button.dataset.view === 'gigs';
    });
    setView('dj');
    renderGigHud(GIG_DURATION);
    showToast('Set lancé · 45 secondes pour remplir les objectifs.');
    window.setTimeout(() => {
      if (elements.padsPanel.scrollIntoView) elements.padsPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 150);
  }

  function endGig() {
    if (!activeGig) return;
    const session = activeGig;
    window.clearInterval(session.timer);
    const evaluation = logic.evaluateGig(logic.GIGS[session.gigIndex], currentGigSession());
    const firstCompletion = evaluation.passed && !career.completedGigs.includes(session.gigIndex);
    activeGig = null;
    elements.gigBanner.hidden = true;
    document.querySelectorAll('.nav-button').forEach((button) => {
      button.disabled = false;
    });
    if (evaluation.passed) career = logic.completeGig(career, session.gigIndex, evaluation);
    saveCareer();
    renderCareer();
    renderGigs();
    showResult(session.gigIndex, evaluation, firstCompletion);
  }

  function showResult(gigIndex, evaluation, firstCompletion) {
    const gig = logic.GIGS[gigIndex];
    resultGigIndex = gigIndex;
    elements.resultEyebrow.textContent = evaluation.passed ? 'SET VALIDÉ' : 'SET À RETENTER';
    elements.resultTitle.textContent = evaluation.passed
      ? gigIndex === logic.GIGS.length - 1 ? 'Festival conquis !' : 'Nouvelle scène débloquée'
      : 'Encore un essai';
    elements.resultMessage.textContent = evaluation.passed
      ? `Score ${evaluation.score}${firstCompletion ? ` · +${gig.reward} hype` : ''}. ${gigIndex === logic.GIGS.length - 1 ? 'Tu as terminé ta carrière de prototype.' : 'Le prochain gig est maintenant disponible.'}`
      : `Score ${evaluation.score}. Relève les objectifs ci-dessous puis lance un nouveau set.`;
    elements.resultRequirements.innerHTML = evaluation.requirements.map((requirement) => `<div class="result-row${requirement.met ? ' met' : ''}"><span class="result-check">${requirement.met ? '✓' : '×'}</span><span>${escapeHtml(requirement.label)} · ${requirement.value}/${requirement.target}</span></div>`).join('');
    elements.retryGigButton.textContent = evaluation.passed ? 'Rejouer' : 'Réessayer';
    elements.resultModal.hidden = false;
  }

  elements.padGrid.addEventListener('click', (event) => {
    const removeButton = event.target.closest('[data-remove-slot]');
    if (removeButton) {
      engine.removeUserSound(Number(removeButton.dataset.removeSlot));
      showToast('Son retiré du pad.');
      return;
    }
    const padButton = event.target.closest('[data-pad]');
    if (padButton) playPad(padButton.dataset.pad);
  });

  elements.importButton.addEventListener('click', () => {
    if (engine.userSounds.every(Boolean)) {
      showToast('Les 4 pads imports sont pleins. Retire un son avec × pour le remplacer.');
      return;
    }
    preferredSlot = null;
    elements.fileInput.value = '';
    elements.fileInput.click();
  });

  elements.fileInput.addEventListener('change', async () => {
    const files = [...elements.fileInput.files];
    const target = preferredSlot;
    preferredSlot = null;
    elements.fileInput.value = '';
    if (!files.length) return;
    if (!await ensureAudio()) return;
    try {
      const imported = await engine.importFiles(files, target);
      if (!imported.length) showToast('Aucun pad libre pour cet import.');
      else showToast(`${imported.length} son${imported.length > 1 ? 's' : ''} importé${imported.length > 1 ? 's' : ''} dans le pad ${imported.map((sound) => sound.slot + 1).join(', ')}.`);
    } catch (error) {
      showToast(error.message);
    }
  });

  elements.loopList.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-loop-action]');
    if (!button) return;
    const slot = button.dataset.slot;
    const action = button.dataset.loopAction;
    if (action === 'record') {
      if (engine.recording) {
        showToast('Attends la fin de l’enregistrement en cours.');
        return;
      }
      if (!await ensureAudio()) return;
      try {
        await engine.startRecording(slot);
        showToast(`REC ${slot} · joue tes pads pendant 2 mesures.`);
      } catch (error) {
        showToast(error.message);
      }
    } else if (action === 'play') {
      engine.toggleLoop(slot);
    } else if (action === 'clear') {
      engine.clearLoop(slot);
      showToast(`Loop ${slot} effacé.`);
    }
  });

  elements.mixerList.addEventListener('input', (event) => {
    const input = event.target.closest('input[data-bus]');
    if (!input) return;
    engine.setBusVolume(input.dataset.bus, input.value);
    const output = $(`bus-${input.dataset.bus}-value`);
    if (output) output.textContent = input.value;
  });

  elements.mixerList.addEventListener('change', () => {
    if (activeGig) activeGig.mixerMoves += 1;
  });

  elements.bpmSlider.addEventListener('input', () => {
    engine.setBpm(Number(elements.bpmSlider.value));
    elements.bpmValue.textContent = elements.bpmSlider.value;
  });

  elements.masterVolume.addEventListener('input', () => {
    engine.setMasterVolume(Number(elements.masterVolume.value));
    elements.masterValue.textContent = elements.masterVolume.value;
  });

  elements.masterVolume.addEventListener('change', () => {
    if (activeGig) activeGig.mixerMoves += 1;
  });

  elements.audioButton.addEventListener('click', async () => {
    const wasActive = Boolean(engine.context && engine.context.state === 'running');
    if (await ensureAudio() && !wasActive) showToast('Audio activé · touche les pads pour jouer.');
  });

  elements.muteButton.addEventListener('click', () => {
    engine.setMuted(!engine.muted);
  });

  elements.careerGigsButton.addEventListener('click', () => setView('gigs'));
  document.querySelectorAll('.nav-button').forEach((button) => {
    button.addEventListener('click', () => setView(button.dataset.view));
  });
  elements.gigList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-gig]');
    if (button) startGig(Number(button.dataset.gig));
  });
  elements.endGigButton.addEventListener('click', endGig);
  elements.closeResultButton.addEventListener('click', () => {
    elements.resultModal.hidden = true;
  });
  elements.retryGigButton.addEventListener('click', () => {
    elements.resultModal.hidden = true;
    startGig(resultGigIndex);
  });
  elements.resultModal.addEventListener('click', (event) => {
    if (event.target === elements.resultModal) elements.resultModal.hidden = true;
  });

  renderCareer();
  renderPads();
  renderLoopStation();
  renderMixer();
  renderTransport();
  renderGigs();

  if ('serviceWorker' in navigator && window.location.protocol.indexOf('http') === 0) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
})();
