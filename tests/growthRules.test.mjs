import assert from 'node:assert/strict';
import test from 'node:test';
import { getInterfaceVisibility, shouldToggleInterface } from '../src/app/interfaceVisibility.ts';
import { buildingHasDemand, getGrowthBuildingId, zoneHasDemand } from '../src/systems/growthRules.ts';

const demand = (overrides = {}) => ({
  residential: 0,
  commercial: 0,
  industrial: 0,
  office: 0,
  reasons: { residential: '', commercial: '', industrial: '', office: '' },
  ...overrides,
});

test('zone growth stops when the matching sector is oversupplied', () => {
  const oversupplied = demand({ residential: -6, commercial: -6, industrial: -6, office: -6 });

  assert.equal(zoneHasDemand('res_low', oversupplied), false);
  assert.equal(zoneHasDemand('com_high', oversupplied), false);
  assert.equal(zoneHasDemand('ind_light', oversupplied), false);
  assert.equal(zoneHasDemand('office', oversupplied), false);
});

test('zone growth remains eligible at the established demand threshold', () => {
  const balanced = demand({ residential: -5, commercial: -5, industrial: -5, office: -5 });

  assert.equal(zoneHasDemand('res_low', balanced), true);
  assert.equal(zoneHasDemand('mixed_use', balanced), true);
  assert.equal(zoneHasDemand('ind_logistics', balanced), true);
  assert.equal(zoneHasDemand('office', balanced), true);
});

test('automatic upgrades use zoned demand or the building sector when unzoned', () => {
  const resOversupply = demand({ residential: -20, commercial: 20 });

  assert.equal(buildingHasDemand('res_high', 'residential', resOversupply), false);
  assert.equal(buildingHasDemand(undefined, 'residential', resOversupply), false);
  assert.equal(buildingHasDemand('com_low', 'residential', resOversupply), true);
  assert.equal(buildingHasDemand(undefined, 'commercial', resOversupply), true);
  assert.equal(buildingHasDemand(undefined, 'commercial', demand({ office: -20 }), 'office_tower'), false);
  assert.equal(buildingHasDemand(undefined, 'commercial', demand({ office: 0 }), 'office_tower'), true);
  assert.equal(buildingHasDemand(undefined, 'services', demand()), false);
});

test('zoned building IDs are stable by day and location', () => {
  const first = getGrowthBuildingId(12, 'pl_segment_1_-1_0');

  assert.equal(getGrowthBuildingId(12, 'pl_segment_1_-1_0'), first);
  assert.notEqual(getGrowthBuildingId(13, 'pl_segment_1_-1_0'), first);
  assert.notEqual(getGrowthBuildingId(12, 'pl_segment_1_-1_1'), first);
});

test('immersive mode hides overlays while keeping its restore control available', () => {
  assert.deepEqual(getInterfaceVisibility('playing', false), {
    showGameControls: true,
    showGlobalOverlays: true,
    showRestoreButton: false,
  });
  assert.deepEqual(getInterfaceVisibility('playing', true), {
    showGameControls: false,
    showGlobalOverlays: false,
    showRestoreButton: true,
  });
});

test('the immersive shortcut only toggles during play and outside text entry', () => {
  assert.equal(shouldToggleInterface('playing', 'u', false, null), true);
  assert.equal(shouldToggleInterface('menu', 'u', false, null), false);
  assert.equal(shouldToggleInterface('playing', 'u', true, null), false);
  assert.equal(shouldToggleInterface('playing', 'u', false, { tagName: 'INPUT' }), false);
  assert.equal(shouldToggleInterface('playing', 'u', false, { isContentEditable: true }), false);
});
