import React, { useState } from 'react';
import {
  BarChart3,
  Bus,
  CheckCircle2,
  DollarSign,
  FlaskConical,
  Lock,
  MapPin,
  Plus,
  Trash2,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useGame } from '../app/GameContext';
import { SECTOR_NAMES, SECTOR_PRICES } from '../data/constants';
import { MISSIONS } from '../data/missions';
import { RESEARCH_NODES } from '../data/research';
import { getScenarioDefinition } from '../data/scenarios';
import { STAGES } from '../data/stages';
import { computeDistrictSummaries } from '../systems/districts';
import {
  evaluateMissions,
  evaluateScenarioVictory,
  evaluateStageProgress,
} from '../systems/progression';
import { ManagementTab, ServiceBudgets, TaxRates } from '../types/game';

const TABS: Array<{ id: ManagementTab; label: string; icon: React.ReactNode }> = [
  { id: 'economy', label: 'Economy', icon: <DollarSign size={14} /> },
  { id: 'population', label: 'Citizens', icon: <Users size={14} /> },
  { id: 'utilities', label: 'Utilities', icon: <Zap size={14} /> },
  { id: 'transport', label: 'Transit', icon: <Bus size={14} /> },
  { id: 'districts', label: 'Districts', icon: <MapPin size={14} /> },
  { id: 'missions', label: 'Goals', icon: <Trophy size={14} /> },
  { id: 'research', label: 'Research', icon: <FlaskConical size={14} /> },
];

const MiniLineChart: React.FC<{ data: number[]; color: string; label: string; suffix?: string }> = ({
  data,
  color,
  label,
  suffix = '',
}) => {
  if (data.length < 2) {
    return (
      <div className="chart-box">
        <div className="chart-head">
          <span>{label}</span>
          <strong>
            {data[0]?.toLocaleString() ?? 0}
            {suffix}
          </strong>
        </div>
        <div className="chart-empty">Gathering history…</div>
      </div>
    );
  }
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = Math.max(1, max - min);
  const points = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * 220;
      const y = 46 - ((v - min) / span) * 38;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const latest = data[data.length - 1];
  return (
    <div className="chart-box">
      <div className="chart-head">
        <span>{label}</span>
        <strong style={{ color }}>
          {latest.toLocaleString()}
          {suffix}
        </strong>
      </div>
      <svg viewBox="0 0 220 52" className="mini-chart-svg">
        <polyline fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" points={points} />
      </svg>
    </div>
  );
};

export const ManagementDashboard: React.FC = () => {
  const { state, dispatch } = useGame();
  const [newDistrictName, setNewDistrictName] = useState('');

  if (!state.managementOpen) return null;

  const { metrics, history } = state;
  const eco = metrics.economy;
  const activeTab = state.managementTab;
  const districtSummaries = computeDistrictSummaries(state.districts, state.entities);
  const stageInfo = evaluateStageProgress(state.currentStage, metrics, state.totalRevenue, state.money);
  const missionStatuses = evaluateMissions(metrics, state.entities, state.districts, state.completedMissions);
  const scenario = getScenarioDefinition(state.scenarioId);
  const scenarioEval = scenario ? evaluateScenarioVictory(state.scenarioId, metrics, state.money) : null;

  const taxKeys: Array<{ key: keyof TaxRates; label: string }> = [
    { key: 'residential', label: 'Residential' },
    { key: 'commercial', label: 'Commercial' },
    { key: 'industrial', label: 'Industrial' },
    { key: 'office', label: 'Office' },
  ];

  const budgetKeys: Array<{ key: keyof ServiceBudgets; label: string }> = [
    { key: 'utilities', label: 'Utilities' },
    { key: 'healthcare', label: 'Healthcare' },
    { key: 'education', label: 'Education' },
    { key: 'safety', label: 'Police & Fire' },
    { key: 'transport', label: 'Public Transit' },
  ];

  return (
    <div className="modal-backdrop" onClick={() => dispatch({ type: 'TOGGLE_MANAGEMENT', open: false })}>
      <div className="modal-card modal-xl" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-row">
            <BarChart3 size={20} color="#38bdf8" />
            <h3>{state.cityName} — City Management</h3>
          </div>
          <button
            className="icon-btn"
            onClick={() => dispatch({ type: 'TOGGLE_MANAGEMENT', open: false })}
            aria-label="Close dashboard"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mgmt-tabs">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={`mgmt-tab ${activeTab === t.id ? 'active' : ''}`}
              onClick={() => dispatch({ type: 'TOGGLE_MANAGEMENT', open: true, tab: t.id })}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        <div className="mgmt-body">
          {/* === ECONOMY === */}
          {activeTab === 'economy' && (
            <div className="mgmt-grid-2">
              <div className="mgmt-section">
                <h4>Daily Budget Breakdown</h4>
                <div className="ledger">
                  <div className="ledger-row"><span>Residential Taxes</span><strong className="pos">+${eco.residentialTax.toLocaleString()}</strong></div>
                  <div className="ledger-row"><span>Commercial Revenue</span><strong className="pos">+${eco.commercialIncome.toLocaleString()}</strong></div>
                  <div className="ledger-row"><span>Industrial Revenue</span><strong className="pos">+${eco.industrialIncome.toLocaleString()}</strong></div>
                  <div className="ledger-row"><span>Office Sector</span><strong className="pos">+${eco.officeIncome.toLocaleString()}</strong></div>
                  <div className="ledger-row"><span>Tourism &amp; Landmarks</span><strong className="pos">+${eco.tourismIncome.toLocaleString()}</strong></div>
                  <div className="ledger-sep" />
                  <div className="ledger-row"><span>Building Upkeep</span><strong className="neg">-${eco.buildingUpkeep.toLocaleString()}</strong></div>
                  <div className="ledger-row"><span>Road &amp; Rail Maint.</span><strong className="neg">-${eco.roadMaintenance.toLocaleString()}</strong></div>
                  <div className="ledger-row"><span>Utilities</span><strong className="neg">-${eco.utilityExpenses.toLocaleString()}</strong></div>
                  <div className="ledger-row"><span>Civic Services</span><strong className="neg">-${eco.serviceExpenses.toLocaleString()}</strong></div>
                  <div className="ledger-row"><span>Public Transit</span><strong className="neg">-${eco.transportExpenses.toLocaleString()}</strong></div>
                  <div className="ledger-row"><span>Loan Payments</span><strong className="neg">-${eco.loanPayments.toLocaleString()}</strong></div>
                  <div className="ledger-sep" />
                  <div className="ledger-row total">
                    <span>Net Daily Balance</span>
                    <strong className={eco.netIncome >= 0 ? 'pos' : 'neg'}>
                      {eco.netIncome >= 0 ? '+' : ''}${eco.netIncome.toLocaleString()}/day
                    </strong>
                  </div>
                  <div className="ledger-row"><span>Total City Asset Value</span><strong>${metrics.cityValue.toLocaleString()}</strong></div>
                </div>

                <h4>Municipal Bonds &amp; Loans</h4>
                <div className="loan-btns">
                  <button
                    className="btn btn-glass btn-sm"
                    onClick={() => dispatch({ type: 'TAKE_LOAN', amount: 25000, label: 'Starter Bond', interestRate: 12, days: 40 })}
                  >
                    +$25k (12%)
                  </button>
                  <button
                    className="btn btn-glass btn-sm"
                    onClick={() => dispatch({ type: 'TAKE_LOAN', amount: 60000, label: 'Metro Bond', interestRate: 15, days: 55 })}
                  >
                    +$60k (15%)
                  </button>
                </div>
                {state.loans.map((loan) => (
                  <div key={loan.id} className="loan-item">
                    <div>
                      <strong>{loan.label}</strong>
                      <span>${loan.remaining.toLocaleString()} left • -${loan.dailyPayment}/day ({loan.daysLeft}d)</span>
                    </div>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => dispatch({ type: 'REPAY_LOAN', loanId: loan.id })}
                    >
                      Pay Off
                    </button>
                  </div>
                ))}
              </div>

              <div className="mgmt-section">
                <h4>Tax Rates (Affects Demand &amp; Happiness)</h4>
                <div className="slider-group">
                  {taxKeys.map((t) => (
                    <label key={t.key} className="slider-row">
                      <span>{t.label}</span>
                      <input
                        type="range"
                        min={5}
                        max={20}
                        step={1}
                        value={state.taxes[t.key]}
                        onChange={(e) => dispatch({ type: 'SET_TAX_RATE', key: t.key, value: Number(e.target.value) })}
                      />
                      <strong>{state.taxes[t.key]}%</strong>
                    </label>
                  ))}
                </div>

                <h4>Service Budgets (Affects Coverage)</h4>
                <div className="slider-group">
                  {budgetKeys.map((b) => (
                    <label key={b.key} className="slider-row">
                      <span>{b.label}</span>
                      <input
                        type="range"
                        min={50}
                        max={150}
                        step={5}
                        value={state.budgets[b.key]}
                        onChange={(e) => dispatch({ type: 'SET_BUDGET', key: b.key, value: Number(e.target.value) })}
                      />
                      <strong>{state.budgets[b.key]}%</strong>
                    </label>
                  ))}
                </div>

                <div className="chart-row">
                  <MiniLineChart data={history.map((h) => h.money)} color="#fbbf24" label="Treasury Trend" />
                  <MiniLineChart data={history.map((h) => h.netIncome)} color="#4ade80" label="Net / Day" />
                </div>
              </div>
            </div>
          )}

          {/* === POPULATION & DEMAND === */}
          {activeTab === 'population' && (
            <div className="mgmt-grid-2">
              <div className="mgmt-section">
                <h4>Demographics &amp; Living Standards</h4>
                <div className="stat-cards-4">
                  <div className="mini-stat-card"><span>Population</span><strong>{metrics.population}</strong></div>
                  <div className="mini-stat-card"><span>Health</span><strong>{metrics.health}%</strong></div>
                  <div className="mini-stat-card"><span>Education</span><strong>{metrics.education}%</strong></div>
                  <div className="mini-stat-card"><span>Safety</span><strong>{metrics.safety}%</strong></div>
                </div>
                <div className="ledger">
                  <div className="ledger-row"><span>Children</span><strong>{metrics.groups.children}</strong></div>
                  <div className="ledger-row"><span>Students</span><strong>{metrics.groups.students}</strong></div>
                  <div className="ledger-row"><span>Working Adults</span><strong>{metrics.groups.workers}</strong></div>
                  <div className="ledger-row"><span>Seniors</span><strong>{metrics.groups.seniors}</strong></div>
                  <div className="ledger-sep" />
                  <div className="ledger-row"><span>Avg. Household Income</span><strong>${metrics.groups.avgHouseholdIncome.toLocaleString()}/yr</strong></div>
                  <div className="ledger-row"><span>Avg. Land Value</span><strong>{metrics.avgLandValue}/100</strong></div>
                  <div className="ledger-row"><span>Employment Rate</span><strong>{metrics.employmentRate}%</strong></div>
                  <div className="ledger-row"><span>Births / Net Migration</span><strong>+{metrics.groups.birthsToday} / {metrics.groups.netMigrationToday >= 0 ? '+' : ''}{metrics.groups.netMigrationToday}</strong></div>
                </div>
              </div>
              <div className="mgmt-section">
                <h4>Zoning Demand Drivers</h4>
                <div className="demand-detail-list">
                  {[
                    { name: 'Residential', val: metrics.demand.residential, reason: metrics.demand.reasons.residential, color: '#4ade80' },
                    { name: 'Commercial', val: metrics.demand.commercial, reason: metrics.demand.reasons.commercial, color: '#38bdf8' },
                    { name: 'Industrial', val: metrics.demand.industrial, reason: metrics.demand.reasons.industrial, color: '#fb923c' },
                    { name: 'Office', val: metrics.demand.office, reason: metrics.demand.reasons.office, color: '#818cf8' },
                  ].map((d) => (
                    <div key={d.name} className="demand-detail-card">
                      <div className="dd-top">
                        <strong>{d.name}</strong>
                        <span style={{ color: d.color }}>{d.val >= 0 ? `+${d.val}` : d.val}</span>
                      </div>
                      <div className="progress-track">
                        <div className="progress-fill" style={{ width: `${Math.max(4, Math.min(100, (d.val + 80) / 1.8))}%`, background: d.color }} />
                      </div>
                      <span className="dd-reason">{d.reason}</span>
                    </div>
                  ))}
                </div>
                <div className="chart-row">
                  <MiniLineChart data={history.map((h) => h.population)} color="#38bdf8" label="Population" />
                  <MiniLineChart data={history.map((h) => h.happiness)} color="#4ade80" label="Happiness" suffix="%" />
                </div>
              </div>
            </div>
          )}

          {/* === UTILITIES === */}
          {activeTab === 'utilities' && (
            <div className="mgmt-section">
              <div className="utility-cards">
                <div className={`util-card ${metrics.utilities.blackout ? 'warn' : ''}`}>
                  <h4>Electricity Grid</h4>
                  <div className="util-num">{metrics.utilities.powerProduced} / {metrics.utilities.powerDemand} MW</div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${Math.min(100, metrics.utilities.powerRatio * 55)}%`, background: metrics.utilities.blackout ? '#ef4444' : '#fbbf24' }} />
                  </div>
                  <p>Renewable share: <strong>{metrics.utilities.renewableShare}%</strong> (Wind &amp; Solar respond to terrain &amp; weather)</p>
                </div>
                <div className={`util-card ${metrics.utilities.waterShortage ? 'warn' : ''}`}>
                  <h4>Water Supply</h4>
                  <div className="util-num">{metrics.utilities.waterProduced} / {metrics.utilities.waterDemand} m³</div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${Math.min(100, metrics.utilities.waterRatio * 55)}%`, background: metrics.utilities.waterShortage ? '#ef4444' : '#38bdf8' }} />
                  </div>
                  <p>{metrics.utilities.waterShortage ? 'Shortage! Add Water Towers or Treatment Plants.' : 'Healthy pressure across neighborhoods.'}</p>
                </div>
                <div className={`util-card ${metrics.utilities.wasteOverflow ? 'warn' : ''}`}>
                  <h4>Waste &amp; Recycling</h4>
                  <div className="util-num">{metrics.utilities.wasteCapacity} / {metrics.utilities.wasteProduced} t</div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${Math.min(100, metrics.utilities.wasteRatio * 55)}%`, background: metrics.utilities.wasteOverflow ? '#ef4444' : '#10b981' }} />
                  </div>
                  <p>Average residential pollution load: <strong>{metrics.pollutionImpact}</strong></p>
                </div>
              </div>
              <div className="overlay-quick-row">
                <button className="btn btn-glass btn-sm" onClick={() => { dispatch({ type: 'SET_OVERLAY', overlay: 'electricity' }); dispatch({ type: 'TOGGLE_MANAGEMENT', open: false }); }}>View Power Overlay</button>
                <button className="btn btn-glass btn-sm" onClick={() => { dispatch({ type: 'SET_OVERLAY', overlay: 'water' }); dispatch({ type: 'TOGGLE_MANAGEMENT', open: false }); }}>View Water Overlay</button>
                <button className="btn btn-glass btn-sm" onClick={() => { dispatch({ type: 'SET_OVERLAY', overlay: 'pollution' }); dispatch({ type: 'TOGGLE_MANAGEMENT', open: false }); }}>View Pollution Overlay</button>
              </div>
            </div>
          )}

          {/* === TRANSPORT === */}
          {activeTab === 'transport' && (
            <div className="mgmt-grid-2">
              <div className="mgmt-section">
                <h4>Road &amp; Transit Network</h4>
                <div className="stat-cards-4">
                  <div className="mini-stat-card"><span>Avg. Flow</span><strong>{metrics.traffic.avgFlow}%</strong></div>
                  <div className="mini-stat-card"><span>Congested</span><strong>{metrics.traffic.congestedRoads}</strong></div>
                  <div className="mini-stat-card"><span>Transit Cov.</span><strong>{metrics.traffic.transitCoverage}%</strong></div>
                  <div className="mini-stat-card"><span>Active Cars</span><strong>{metrics.traffic.activeVehicles}</strong></div>
                </div>
                <div className="ledger">
                  <div className="ledger-row"><span>Total Road Segments</span><strong>{metrics.totalRoads}</strong></div>
                  <div className="ledger-row"><span>Road Connectivity</span><strong>{metrics.roadConnectedRatio}%</strong></div>
                  <div className="ledger-row"><span>Active Bus Routes</span><strong>{metrics.traffic.busRoutes}</strong></div>
                  <div className="ledger-row"><span>Metro Stations</span><strong>{metrics.traffic.metroStations}</strong></div>
                  <div className="ledger-row"><span>Rail Terminals</span><strong>{metrics.traffic.railStations}</strong></div>
                </div>
                <div className="overlay-quick-row">
                  <button className="btn btn-primary btn-sm" onClick={() => { dispatch({ type: 'SET_OVERLAY', overlay: 'traffic' }); dispatch({ type: 'TOGGLE_MANAGEMENT', open: false }); }}>Inspect Traffic Overlay</button>
                  <button className="btn btn-glass btn-sm" onClick={() => { dispatch({ type: 'SET_OVERLAY', overlay: 'transport' }); dispatch({ type: 'TOGGLE_MANAGEMENT', open: false }); }}>Transit Coverage</button>
                </div>
              </div>
              <div className="mgmt-section">
                <h4>Traffic Flow Trend</h4>
                <MiniLineChart data={history.map((h) => h.trafficFlow)} color="#38bdf8" label="Network Efficiency" suffix="%" />
                <p className="modal-body-text" style={{ marginTop: 10 }}>
                  Upgrade busy 2-lane roads to <strong>4L Avenues</strong>, <strong>6L Boulevards</strong>, or <strong>Express Highways</strong>. Placing Bus Stops, Metro Stations, and Rail Terminals noticeably reduces congestion.
                </p>
              </div>
            </div>
          )}

          {/* === DISTRICTS & LAND EXPANSION === */}
          {activeTab === 'districts' && (
            <div className="mgmt-grid-2">
              <div className="mgmt-section">
                <h4>Named Districts &amp; Policies</h4>
                <div className="inline-create">
                  <input
                    className="text-input"
                    placeholder="e.g. Financial Quarter, Old Town..."
                    value={newDistrictName}
                    onChange={(e) => setNewDistrictName(e.target.value)}
                  />
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      dispatch({ type: 'CREATE_DISTRICT', name: newDistrictName });
                      setNewDistrictName('');
                    }}
                  >
                    <Plus size={14} /> Add
                  </button>
                </div>
                <div className="district-list">
                  {districtSummaries.length === 0 && (
                    <p className="chart-empty">No districts yet. Create one, then drag-paint tiles on the map.</p>
                  )}
                  {districtSummaries.map((ds) => (
                    <div
                      key={ds.district.id}
                      className={`district-item ${state.activeDistrictId === ds.district.id ? 'active' : ''}`}
                    >
                      <div className="di-head">
                        <span className="hint-dot" style={{ background: ds.district.color }} />
                        <strong>{ds.district.name}</strong>
                        <span className="di-meta">{ds.cellCount} tiles • {ds.population} pop • Lv {ds.avgLevel}</span>
                        <button
                          className="btn btn-glass btn-sm"
                          onClick={() => {
                            dispatch({ type: 'SET_ACTIVE_DISTRICT', districtId: ds.district.id });
                            dispatch({ type: 'SET_TOOL_MODE', mode: 'district' });
                            dispatch({ type: 'SET_OVERLAY', overlay: 'districts' });
                            dispatch({ type: 'TOGGLE_MANAGEMENT', open: false });
                          }}
                        >
                          Paint
                        </button>
                        <button
                          className="icon-btn"
                          onClick={() => dispatch({ type: 'DELETE_DISTRICT', districtId: ds.district.id })}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                      <div className="di-policies">
                        <label>
                          <input
                            type="checkbox"
                            checked={ds.district.policies.ecoFriendly}
                            onChange={(e) => dispatch({ type: 'UPDATE_DISTRICT_POLICY', districtId: ds.district.id, patch: { ecoFriendly: e.target.checked } })}
                          />
                          Eco Policy (-28% pollution)
                        </label>
                        <label>
                          <input
                            type="checkbox"
                            checked={ds.district.policies.freeTransit}
                            onChange={(e) => dispatch({ type: 'UPDATE_DISTRICT_POLICY', districtId: ds.district.id, patch: { freeTransit: e.target.checked } })}
                          />
                          Free Transit
                        </label>
                        <label>
                          <input
                            type="checkbox"
                            checked={ds.district.policies.tourismFocus}
                            onChange={(e) => dispatch({ type: 'UPDATE_DISTRICT_POLICY', districtId: ds.district.id, patch: { tourismFocus: e.target.checked } })}
                          />
                          Tourism Boost
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mgmt-section">
                <h4>World Expansion Sectors (3 × 3 Grid — 48×48)</h4>
                <div className="sector-grid">
                  {Array.from({ length: 9 }, (_, idx) => {
                    const owned = state.unlockedSectors.includes(idx);
                    const price = SECTOR_PRICES[idx];
                    return (
                      <button
                        key={idx}
                        disabled={owned}
                        className={`sector-cell ${owned ? 'owned' : ''}`}
                        onClick={() => dispatch({ type: 'PURCHASE_SECTOR', sectorIndex: idx })}
                      >
                        <strong>{SECTOR_NAMES[idx]}</strong>
                        <span>{owned ? 'Owned' : `$${price.toLocaleString()}`}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* === MISSIONS, STAGES & SCENARIO === */}
          {activeTab === 'missions' && (
            <div className="mgmt-grid-2">
              <div className="mgmt-section">
                {scenario && scenarioEval && (
                  <div className="milestone-next-box" style={{ marginBottom: 12 }}>
                    <div className="next-head">
                      <div>
                        <span className="eyebrow">Scenario Goals</span>
                        <h4>{scenario.name}</h4>
                      </div>
                      {scenarioEval.completed && <span className="grant-badge">VICTORY!</span>}
                    </div>
                    {scenarioEval.goals.map((g) => (
                      <div key={g.id} className={`req-row ${g.met ? 'met' : ''}`}>
                        <span>{g.label}</span>
                        <span>{g.current.toLocaleString()} / {g.target.toLocaleString()} {g.met && <CheckCircle2 size={13} color="#22c55e" />}</span>
                      </div>
                    ))}
                  </div>
                )}

                <h4>City Stage: {stageInfo.currentStage.name} (Lv {state.currentStage})</h4>
                {!stageInfo.isMaxStage && stageInfo.nextStage && (
                  <div className="milestone-next-box">
                    <div className="next-head">
                      <strong>Next: {stageInfo.nextStage.name}</strong>
                      <span className="grant-badge">+${stageInfo.nextStage.bonusGrant.toLocaleString()}</span>
                    </div>
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${stageInfo.progressPercent}%` }} />
                    </div>
                    {stageInfo.requirements.map((r) => (
                      <div key={r.id} className={`req-row ${r.met ? 'met' : ''}`}>
                        <span>{r.label}</span>
                        <span>{r.current.toLocaleString()} / {r.target.toLocaleString()} {r.met && <CheckCircle2 size={13} color="#22c55e" />}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="stages-timeline" style={{ marginTop: 10 }}>
                  {STAGES.map((st) => {
                    const unlocked = state.unlockedStages.includes(st.stage);
                    return (
                      <div key={st.stage} className={`stage-item ${unlocked ? 'unlocked' : ''} ${st.stage === state.currentStage ? 'current' : ''}`}>
                        <div className="stage-num">{unlocked ? st.stage : <Lock size={12} />}</div>
                        <div className="stage-item-body">
                          <strong>{st.name}</strong>
                          <p>{st.unlockSummary}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mgmt-section">
                <h4>Career Objectives &amp; Rewards</h4>
                <div className="mission-list">
                  {MISSIONS.map((m) => {
                    const ms = missionStatuses.find((s) => s.id === m.id)!;
                    return (
                      <div key={m.id} className={`mission-card ${ms.completed ? 'done' : ''}`}>
                        <div className="mc-top">
                          <strong>{m.title}</strong>
                          <span className="mc-reward">+${m.rewardCash.toLocaleString()}</span>
                        </div>
                        <p>{m.description}</p>
                        <div className="mc-foot">
                          <span>{Math.min(ms.current, ms.target).toLocaleString()} / {ms.target.toLocaleString()}</span>
                          {ms.completed && <span className="pos">Completed ✓</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* === RESEARCH === */}
          {activeTab === 'research' && (
            <div className="research-grid">
              {RESEARCH_NODES.map((node) => {
                const done = state.unlockedResearch.includes(node.id);
                const prereqMet = !node.requires || state.unlockedResearch.includes(node.requires);
                const stageMet = state.currentStage >= node.minStage;
                const canBuy = !done && prereqMet && stageMet;
                return (
                  <div key={node.id} className={`research-card ${done ? 'done' : ''} ${!prereqMet || !stageMet ? 'locked' : ''}`}>
                    <div className="mc-top">
                      <strong>{node.name}</strong>
                      <span className="diff-pill">{node.category}</span>
                    </div>
                    <p>{node.description}</p>
                    <div className="research-effect">{node.effectLabel}</div>
                    <div className="mc-foot">
                      <span>Stage {node.minStage}+</span>
                      {done ? (
                        <span className="pos">Researched ✓</span>
                      ) : (
                        <button
                          className="btn btn-primary btn-sm"
                          disabled={!canBuy}
                          onClick={() => dispatch({ type: 'UNLOCK_RESEARCH', researchId: node.id })}
                        >
                          Research (${node.cost.toLocaleString()})
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
