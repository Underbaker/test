const test = require('node:test');
const assert = require('node:assert/strict');
const logic = require('../dj/logic.js');

test('la carrière commence sur le petit gig du café', () => {
  const career = logic.createInitialCareer();
  assert.equal(career.unlockedGig, 0);
  assert.equal(logic.getGigStatus(career, 0), 'available');
  assert.equal(logic.getGigStatus(career, 1), 'locked');
});

test('un set valide débloque le gig suivant et conserve le record', () => {
  const career = logic.createInitialCareer();
  const evaluation = logic.evaluateGig(logic.GIGS[0], {
    padIds: ['kick', 'snare', 'hat'],
    loops: [],
    importedPadIds: [],
    mixerMoves: 2
  });
  assert.equal(evaluation.passed, true);
  const updated = logic.completeGig(career, 0, evaluation);
  assert.equal(updated.unlockedGig, 1);
  assert.deepEqual(updated.completedGigs, [0]);
  assert.equal(updated.totalHype, 50);
  assert.equal(updated.bestScores[0], evaluation.score);
});

test('un set échoué ne débloque rien', () => {
  const career = logic.createInitialCareer();
  const evaluation = logic.evaluateGig(logic.GIGS[1], {
    padIds: ['kick'],
    loops: [],
    importedPadIds: []
  });
  assert.equal(evaluation.passed, false);
  assert.deepEqual(logic.completeGig(career, 1, evaluation), career);
});

test('rejouer un gig validé ne double pas la récompense', () => {
  const career = logic.createInitialCareer();
  const evaluation = logic.evaluateGig(logic.GIGS[0], {
    padIds: ['kick', 'snare', 'hat'],
    loops: [],
    importedPadIds: [],
    mixerMoves: 0
  });
  const once = logic.completeGig(career, 0, evaluation);
  const twice = logic.completeGig(once, 0, { ...evaluation, score: evaluation.score + 20 });
  assert.equal(twice.totalHype, 50);
  assert.equal(twice.bestScores[0], evaluation.score + 20);
  assert.deepEqual(twice.completedGigs, [0]);
});

test('le festival demande aussi un son importé', () => {
  const evaluation = logic.evaluateGig(logic.GIGS[3], {
    padIds: ['kick', 'snare', 'hat', 'bass', 'chord', 'lead', 'user1', 'user2'],
    loops: ['A', 'B'],
    importedPadIds: []
  });
  assert.equal(evaluation.passed, false);
  const withImport = logic.evaluateGig(logic.GIGS[3], {
    padIds: ['kick', 'snare', 'hat', 'bass', 'chord', 'lead', 'user1', 'user2'],
    loops: ['A', 'B'],
    importedPadIds: ['user1']
  });
  assert.equal(withImport.passed, true);
});

test('les événements de loop sont dédupliqués, triés et repliés sur 32 pas', () => {
  const events = logic.normalizeLoopEvents([
    { padId: 'lead', step: 34 },
    { padId: 'kick', step: 2 },
    { padId: 'kick', step: 2 },
    { padId: 'unknown', step: 4 },
    { padId: 'hat', step: -1 }
  ]);
  assert.deepEqual(events, [
    { padId: 'kick', step: 2 },
    { padId: 'lead', step: 2 },
    { padId: 'hat', step: 31 }
  ]);
});

test('le stockage invalide est nettoyé sans casser la carrière', () => {
  const career = logic.sanitizeCareer({
    unlockedGig: 99,
    completedGigs: [0, 0, 99, 'x'],
    bestScores: { 0: 42, 99: 100, x: -2 },
    totalHype: -10
  });
  assert.equal(career.unlockedGig, 3);
  assert.deepEqual(career.completedGigs, [0]);
  assert.deepEqual(career.bestScores, { 0: 42 });
  assert.equal(career.totalHype, 0);
});

test('les labels de pas suivent la grille 2 mesures en 16e', () => {
  assert.equal(logic.getLoopStepLabel(0), '1.1');
  assert.equal(logic.getLoopStepLabel(4), '2.1');
  assert.equal(logic.getLoopStepLabel(31), '8.4');
  assert.equal(logic.formatSeconds(45), '0:45');
});
