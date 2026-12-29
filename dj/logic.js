(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.DJLogic = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const LOOP_STEPS = 32;

  const PAD_DEFINITIONS = [
    { id: 'kick', name: 'Kick', hint: 'Impact', group: 'drums', color: '#ff5c8a', symbol: '●' },
    { id: 'snare', name: 'Snare', hint: 'Crack', group: 'drums', color: '#ff8a5c', symbol: '◆' },
    { id: 'hat', name: 'Charley', hint: 'Hi-hat', group: 'drums', color: '#ffc857', symbol: '×' },
    { id: 'bass', name: 'Basse', hint: 'Grave', group: 'bass', color: '#8b7cff', symbol: '▼' },
    { id: 'chord', name: 'Accords', hint: 'Nappes', group: 'chords', color: '#55d6be', symbol: '◆' },
    { id: 'lead', name: 'Lead', hint: 'Aigu', group: 'lead', color: '#55b8ff', symbol: '✦' },
    { id: 'user1', name: 'Son 1', hint: 'Import', group: 'user', color: '#f48cff', symbol: '+', userSlot: 0 },
    { id: 'user2', name: 'Son 2', hint: 'Import', group: 'user', color: '#f48cff', symbol: '+', userSlot: 1 },
    { id: 'user3', name: 'Son 3', hint: 'Import', group: 'user', color: '#f48cff', symbol: '+', userSlot: 2 },
    { id: 'user4', name: 'Son 4', hint: 'Import', group: 'user', color: '#f48cff', symbol: '+', userSlot: 3 }
  ];

  const GIGS = [
    {
      id: 'cafe',
      name: 'Open mic du café',
      subtitle: 'Une petite scène pour trouver ton groove.',
      requirement: { pads: 3, loops: 0, imported: 0 },
      reward: 50,
      color: '#55d6be'
    },
    {
      id: 'soiree',
      name: 'Soirée locale',
      subtitle: 'La foule répond quand tes loops entrent.',
      requirement: { pads: 4, loops: 1, imported: 0 },
      reward: 100,
      color: '#55b8ff'
    },
    {
      id: 'club',
      name: 'Club underground',
      subtitle: 'Deux loops, six sons et beaucoup d’énergie.',
      requirement: { pads: 6, loops: 2, imported: 0 },
      reward: 200,
      color: '#b28cff'
    },
    {
      id: 'festival',
      name: 'Festival principal',
      subtitle: 'Ta signature : tes pads, tes loops, tes sons.',
      requirement: { pads: 8, loops: 2, imported: 1 },
      reward: 500,
      color: '#ff5c8a'
    }
  ];

  function createInitialCareer() {
    return {
      unlockedGig: 0,
      completedGigs: [],
      bestScores: {},
      totalHype: 0
    };
  }

  function sanitizeCareer(value) {
    const initial = createInitialCareer();
    if (!value || typeof value !== 'object') return initial;
    const completedGigs = Array.isArray(value.completedGigs)
      ? [...new Set(value.completedGigs.filter((index) => Number.isInteger(index) && index >= 0 && index < GIGS.length))].sort((a, b) => a - b)
      : [];
    const bestScores = {};
    if (value.bestScores && typeof value.bestScores === 'object') {
      Object.keys(value.bestScores).forEach((key) => {
        const index = Number(key);
        const score = Number(value.bestScores[key]);
        if (Number.isInteger(index) && index >= 0 && index < GIGS.length && Number.isFinite(score) && score >= 0) {
          bestScores[index] = Math.round(score);
        }
      });
    }
    return {
      unlockedGig: Number.isInteger(value.unlockedGig)
        ? Math.max(0, Math.min(GIGS.length - 1, value.unlockedGig))
        : Math.min(GIGS.length - 1, completedGigs.length),
      completedGigs,
      bestScores,
      totalHype: Number.isFinite(value.totalHype) && value.totalHype >= 0 ? Math.round(value.totalHype) : 0
    };
  }

  function getGigRequirements(gig) {
    const requirements = [
      { id: 'pads', label: `Utiliser ${gig.requirement.pads} pads différents` }
    ];
    if (gig.requirement.loops > 0) {
      requirements.push({ id: 'loops', label: `Avoir ${gig.requirement.loops} loop${gig.requirement.loops > 1 ? 's' : ''} actif${gig.requirement.loops > 1 ? 's' : ''} à la fin` });
    }
    if (gig.requirement.imported > 0) {
      requirements.push({ id: 'imported', label: `Jouer ${gig.requirement.imported} son importé` });
    }
    return requirements;
  }

  function evaluateGig(gig, session) {
    const safeSession = session || {};
    const padIds = new Set(safeSession.padIds || []);
    const importedPadIds = new Set(safeSession.importedPadIds || []);
    const loops = Array.isArray(safeSession.loops) ? [...new Set(safeSession.loops)] : [];
    const mixerMoves = Number.isFinite(safeSession.mixerMoves) ? safeSession.mixerMoves : 0;
    const values = {
      pads: padIds.size,
      loops: loops.length,
      imported: importedPadIds.size
    };
    const requirements = getGigRequirements(gig).map((requirement) => ({
      ...requirement,
      met: values[requirement.id] >= gig.requirement[requirement.id],
      value: values[requirement.id],
      target: gig.requirement[requirement.id]
    }));
    const score = padIds.size * 10 + loops.length * 15 + importedPadIds.size * 5 + mixerMoves;
    return {
      passed: requirements.every((requirement) => requirement.met),
      score,
      requirements,
      values
    };
  }

  function completeGig(career, gigIndex, evaluation) {
    const safeCareer = sanitizeCareer(career);
    if (!evaluation || !evaluation.passed || !GIGS[gigIndex]) return safeCareer;
    const completed = new Set(safeCareer.completedGigs);
    const firstCompletion = !completed.has(gigIndex);
    completed.add(gigIndex);
    const bestScores = { ...safeCareer.bestScores };
    bestScores[gigIndex] = Math.max(bestScores[gigIndex] || 0, evaluation.score);
    return {
      unlockedGig: Math.max(safeCareer.unlockedGig, Math.min(GIGS.length - 1, gigIndex + 1)),
      completedGigs: [...completed].sort((a, b) => a - b),
      bestScores,
      totalHype: safeCareer.totalHype + (firstCompletion ? GIGS[gigIndex].reward : 0)
    };
  }

  function getGigStatus(career, gigIndex) {
    const safeCareer = sanitizeCareer(career);
    if (safeCareer.completedGigs.includes(gigIndex)) return 'completed';
    if (gigIndex <= safeCareer.unlockedGig) return 'available';
    return 'locked';
  }

  function isCareerComplete(career) {
    const safeCareer = sanitizeCareer(career);
    return GIGS.every((gig, index) => safeCareer.completedGigs.includes(index));
  }

  function normalizeLoopEvents(events) {
    if (!Array.isArray(events)) return [];
    const validPadIds = new Set(PAD_DEFINITIONS.map((pad) => pad.id));
    const unique = new Map();
    events.forEach((event) => {
      if (!event || !validPadIds.has(event.padId) || !Number.isFinite(event.step)) return;
      const step = ((Math.round(event.step) % LOOP_STEPS) + LOOP_STEPS) % LOOP_STEPS;
      const key = `${step}:${event.padId}`;
      if (!unique.has(key)) unique.set(key, { padId: event.padId, step });
    });
    return [...unique.values()].sort((a, b) => a.step - b.step || a.padId.localeCompare(b.padId));
  }

  function getLoopStepLabel(step) {
    const safeStep = ((Math.round(step) % LOOP_STEPS) + LOOP_STEPS) % LOOP_STEPS;
    return `${Math.floor(safeStep / 4) + 1}.${(safeStep % 4) + 1}`;
  }

  function formatSeconds(seconds) {
    const safeSeconds = Math.max(0, Math.ceil(seconds));
    return `${Math.floor(safeSeconds / 60)}:${String(safeSeconds % 60).padStart(2, '0')}`;
  }

  return {
    LOOP_STEPS,
    PAD_DEFINITIONS,
    GIGS,
    createInitialCareer,
    sanitizeCareer,
    getGigRequirements,
    evaluateGig,
    completeGig,
    getGigStatus,
    isCareerComplete,
    normalizeLoopEvents,
    getLoopStepLabel,
    formatSeconds
  };
});
