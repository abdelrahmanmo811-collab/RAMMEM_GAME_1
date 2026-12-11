import { clamp01 } from './motionIntelligenceService';
import type {
  AttemptRecord,
  SessionRecord,
  TrainingDifficulty,
  TrainingEvidenceMetric,
  TrainingExerciseMetrics,
  TrainingExerciseRun,
  TrainingProfile,
  TrainingRecommendation,
  TrainingSkillId,
  TrainingWeakness,
} from '../types/game';

export const MIN_MOTION_ATTEMPTS_FOR_DIAGNOSIS = 3;
export const MIN_GRAB_EVENTS_FOR_PINCH_DIAGNOSIS = 4;

export interface TrainingDrillBlueprint {
  skillId: TrainingSkillId;
  titleAr: string;
  titleEn: string;
  objectiveAr: string;
  objectiveEn: string;
  instructionsAr: string;
  instructionsEn: string;
  successCriteriaAr: string;
  successCriteriaEn: string;
  defaultReps: Record<TrainingDifficulty, number>;
  defaultDurationSec: Record<TrainingDifficulty, number>;
}

export const TRAINING_DRILL_BLUEPRINTS: Record<
  TrainingSkillId,
  TrainingDrillBlueprint
> = {
  target_accuracy: {
    skillId: 'target_accuracy',
    titleAr: 'تدريب دقة التوجيه والإفلات',
    titleEn: 'Target Accuracy Drill',
    objectiveAr:
      'تحسين محاذاة القطعة داخل الإطار المستهدف وتقليل خطأ المسافة عند الإفلات.',
    objectiveEn:
      'Improve fragment alignment inside the target reticle and reduce release distance error.',
    instructionsAr:
      'أغلق أصابع يدك الخمسة في قبضة (أو بالسحب) لالتقاط القطعة الذهبية، وحرّكها نحو الدائرة الفيروزية المضيئة، ثم افتح كفّك بالكامل لإفلاتها في المركز بدقة.',
    instructionsEn:
      'Close all 5 fingers into a fist (or click-drag) to grab the golden fragment, guide it into the glowing turquoise ring, and open your full palm to release precisely at center.',
    successCriteriaAr: 'إكمال التكرارات بدقة هدف لا تقل عن 75% داخل نطاق المحاذاة.',
    successCriteriaEn:
      'Complete target placements with at least 75% average target accuracy.',
    defaultReps: { foundational: 4, standard: 5, focused: 6 },
    defaultDurationSec: { foundational: 40, standard: 45, focused: 50 },
  },
  holding_stability: {
    skillId: 'holding_stability',
    titleAr: 'تدريب ثبات الإمساك والتحكم',
    titleEn: 'Holding Stability Drill',
    objectiveAr:
      'تقليل الاهتزاز الجانبي والحفاظ على ثبات اليد أثناء الحمل والاستقرار قبل الإفلات.',
    objectiveEn:
      'Minimize lateral tremor and maintain a steady hold before releasing into the target zone.',
    instructionsAr:
      'أمسك النواة الذهبية وحافظ على بقائها داخل ممر وحلقة الثبات بهدوء دون اهتزاز مفاجئ حتى يمتلئ مؤشر الاستقرار.',
    instructionsEn:
      'Hold the golden core steady inside the stabilization ring without sudden shakes until the hold timer completes.',
    successCriteriaAr:
      'الحفاظ على ثبات الإمساك بنسبة 75% فأكثر وتجنب السقوط المبكر.',
    successCriteriaEn:
      'Maintain at least 75% holding stability without premature drops.',
    defaultReps: { foundational: 3, standard: 4, focused: 5 },
    defaultDurationSec: { foundational: 35, standard: 40, focused: 45 },
  },
  smooth_movement: {
    skillId: 'smooth_movement',
    titleAr: 'تدريب الحركة الانسيابية',
    titleEn: 'Smooth Movement Drill',
    objectiveAr:
      'بناء حركة متصلة ومنتظمة السرعة وتقليل التوقفات والقفزات المفاجئة أثناء السحب.',
    objectiveEn:
      'Develop fluid, evenly paced hand travel and reduce sudden speed spikes or jerky corrections.',
    instructionsAr:
      'اسحب القطعة الذهبية بانسيابية على طول القوس الإرشادي من نقطة البداية إلى النهاية بسرعة متزنة.',
    instructionsEn:
      'Glide the golden fragment smoothly along the guided arc from start to finish at an even pace.',
    successCriteriaAr:
      'تحقيق سلاسة حركة لا تقل عن 72% عبر مسارات متصلة.',
    successCriteriaEn:
      'Achieve at least 72% movement smoothness across connected glides.',
    defaultReps: { foundational: 4, standard: 5, focused: 6 },
    defaultDurationSec: { foundational: 40, standard: 45, focused: 50 },
  },
  path_efficiency: {
    skillId: 'path_efficiency',
    titleAr: 'تدريب كفاءة المسار المباشر',
    titleEn: 'Path Efficiency Drill',
    objectiveAr:
      'تقليص الانحرافات الزائدة والوصول إلى الموضع المستهدف بأقصر مسار مباشر آمن.',
    objectiveEn:
      'Reduce unnecessary detours and travel directly from pickup to target within the corridor.',
    instructionsAr:
      'انقل القطعة من موضع الالتقاط إلى الهدف عبر الممر الذهبي المستقيم دون الدوران خارج المسار.',
    instructionsEn:
      'Transport the fragment from pickup to target along the direct golden corridor without drifting off-path.',
    successCriteriaAr:
      'تحقيق كفاءة مسار لا تقل عن 75% بين نقطة الالتقاط والهدف.',
    successCriteriaEn:
      'Reach at least 75% path efficiency relative to direct distance.',
    defaultReps: { foundational: 4, standard: 5, focused: 6 },
    defaultDurationSec: { foundational: 35, standard: 40, focused: 45 },
  },
  pinch_control: {
    skillId: 'pinch_control',
    titleAr: 'تدريب التحكم بقبضة اليد والإفلات',
    titleEn: 'Five-Finger Grab & Release Drill',
    objectiveAr:
      'تحسين توقيت إغلاق القبضة الخمسية (أو الضغط) والإبقاء على الإمساك المحكم ثم فتح الكف بالكامل لإفلات متزن.',
    objectiveEn:
      'Improve intentional five-finger fist grab timing, sustained hold control, and clean open-palm release.',
    instructionsAr:
      'أدخل المؤشر داخل حلقة الالتقاط وأغلق أصابعك الخمسة في قبضة طبيعية (أو اضغط باستمرار) ثم افتح كفّك بالكامل في حلقة الإفلات.',
    instructionsEn:
      'Move inside the capture ring, close all 5 fingers into a fist (or press-hold), carry to the release pad, and open your full palm cleanly.',
    successCriteriaAr:
      'تحقيق موثوقية التقاط وإفلات لا تقل عن 75% بدون محاولات فاشلة متكررة.',
    successCriteriaEn:
      'Achieve at least 75% five-finger grab-and-release reliability with minimal false grabs.',
    defaultReps: { foundational: 4, standard: 5, focused: 6 },
    defaultDurationSec: { foundational: 35, standard: 40, focused: 45 },
  },
};

export const ALL_TRAINING_SKILLS: TrainingSkillId[] = [
  'target_accuracy',
  'holding_stability',
  'smooth_movement',
  'path_efficiency',
  'pinch_control',
];

const WEAKNESS_THRESHOLDS: Record<
  TrainingSkillId,
  { moderate: number; high: number }
> = {
  target_accuracy: { moderate: 0.72, high: 0.56 },
  holding_stability: { moderate: 0.72, high: 0.56 },
  smooth_movement: { moderate: 0.7, high: 0.54 },
  path_efficiency: { moderate: 0.7, high: 0.54 },
  pinch_control: { moderate: 0.72, high: 0.55 },
};

function meanFinite(values: Array<number | null | undefined>): number | null {
  const valid = values.filter(
    (v): v is number => v !== null && v !== undefined && Number.isFinite(v)
  );
  if (valid.length === 0) return null;
  return valid.reduce((sum, v) => sum + v, 0) / valid.length;
}

function collectRecentValidAttempts(sessions: SessionRecord[]): AttemptRecord[] {
  const collected: AttemptRecord[] = [];
  for (const session of sessions) {
    if (!Array.isArray(session.attempts)) continue;
    for (const att of session.attempts) {
      if (att.hasSufficientData !== false) {
        collected.push(att);
      }
    }
    if (collected.length >= 24) break;
  }
  return collected.slice(0, 24);
}

function collectRecentGrabTotals(sessions: SessionRecord[]): {
  successfulGrabs: number;
  failedGrabs: number;
  totalGrabs: number;
} {
  let successfulGrabs = 0;
  let failedGrabs = 0;
  for (const session of sessions.slice(0, 6)) {
    const counters = session.eventCounters;
    if (!counters) continue;
    successfulGrabs += Math.max(0, counters.successfulGrabs || 0);
    failedGrabs += Math.max(0, counters.failedGrabs || 0);
  }
  return {
    successfulGrabs,
    failedGrabs,
    totalGrabs: successfulGrabs + failedGrabs,
  };
}

function chooseDifficulty(score: number): TrainingDifficulty {
  if (score < 0.58) return 'foundational';
  if (score < 0.76) return 'standard';
  return 'focused';
}

function buildRecommendationFromBlueprint(
  skillId: TrainingSkillId,
  difficulty: TrainingDifficulty,
  priority: number,
  isPersonalized: boolean,
  reasonAr: string,
  reasonEn: string,
  evidenceSummaryAr: string,
  evidenceSummaryEn: string
): TrainingRecommendation {
  const bp = TRAINING_DRILL_BLUEPRINTS[skillId];
  return {
    id: `rec_${skillId}_${difficulty}`,
    skillId,
    difficulty,
    priority,
    isPersonalized,
    titleAr: bp.titleAr,
    titleEn: bp.titleEn,
    objectiveAr: bp.objectiveAr,
    objectiveEn: bp.objectiveEn,
    instructionsAr: bp.instructionsAr,
    instructionsEn: bp.instructionsEn,
    repsTarget: bp.defaultReps[difficulty],
    suggestedDurationSec: bp.defaultDurationSec[difficulty],
    successCriteriaAr: bp.successCriteriaAr,
    successCriteriaEn: bp.successCriteriaEn,
    reasonAr,
    reasonEn,
    evidenceSummaryAr,
    evidenceSummaryEn,
  };
}

/**
 * Analyzes real recorded campaign telemetry (plus completed training runs count)
 * to build an honest, evidence-backed TrainingProfile.
 * Never fabricates weaknesses or scores when data is missing or insufficient.
 */
export function buildTrainingProfile(
  sessions: SessionRecord[],
  trainingHistory: TrainingExerciseRun[] = []
): TrainingProfile {
  const totalRawAttempts = sessions.reduce(
    (sum, s) => sum + (Array.isArray(s.attempts) ? s.attempts.length : 0),
    0
  );
  const validAttempts = collectRecentValidAttempts(sessions);
  const grabTotals = collectRecentGrabTotals(sessions);
  const completedTrainingCount = trainingHistory.filter((r) => r.completed).length;

  const targetAccValues = validAttempts.map((a) => a.accuracy);
  const stabilityValues = validAttempts.map((a) => a.stability);
  const smoothnessValues = validAttempts.map((a) => a.movementSmoothness);
  const pathEffValues = validAttempts.map((a) => a.pathEfficiency);

  const countNonNull = (arr: Array<number | null | undefined>) =>
    arr.filter((v) => v !== null && v !== undefined && Number.isFinite(v)).length;

  const accCount = countNonNull(targetAccValues);
  const stabCount = countNonNull(stabilityValues);
  const smoothCount = countNonNull(smoothnessValues);
  const pathCount = countNonNull(pathEffValues);

  const pinchHasSufficient =
    grabTotals.totalGrabs >= MIN_GRAB_EVENTS_FOR_PINCH_DIAGNOSIS;
  const pinchAvg = pinchHasSufficient
    ? clamp01(grabTotals.successfulGrabs / grabTotals.totalGrabs)
    : null;

  const skillSnapshots: Record<TrainingSkillId, TrainingEvidenceMetric> = {
    target_accuracy: {
      skillId: 'target_accuracy',
      averageValue:
        accCount >= MIN_MOTION_ATTEMPTS_FOR_DIAGNOSIS
          ? meanFinite(targetAccValues)
          : null,
      validSampleCount: accCount,
      requiredSampleCount: MIN_MOTION_ATTEMPTS_FOR_DIAGNOSIS,
      hasSufficientData: accCount >= MIN_MOTION_ATTEMPTS_FOR_DIAGNOSIS,
    },
    holding_stability: {
      skillId: 'holding_stability',
      averageValue:
        stabCount >= MIN_MOTION_ATTEMPTS_FOR_DIAGNOSIS
          ? meanFinite(stabilityValues)
          : null,
      validSampleCount: stabCount,
      requiredSampleCount: MIN_MOTION_ATTEMPTS_FOR_DIAGNOSIS,
      hasSufficientData: stabCount >= MIN_MOTION_ATTEMPTS_FOR_DIAGNOSIS,
    },
    smooth_movement: {
      skillId: 'smooth_movement',
      averageValue:
        smoothCount >= MIN_MOTION_ATTEMPTS_FOR_DIAGNOSIS
          ? meanFinite(smoothnessValues)
          : null,
      validSampleCount: smoothCount,
      requiredSampleCount: MIN_MOTION_ATTEMPTS_FOR_DIAGNOSIS,
      hasSufficientData: smoothCount >= MIN_MOTION_ATTEMPTS_FOR_DIAGNOSIS,
    },
    path_efficiency: {
      skillId: 'path_efficiency',
      averageValue:
        pathCount >= MIN_MOTION_ATTEMPTS_FOR_DIAGNOSIS
          ? meanFinite(pathEffValues)
          : null,
      validSampleCount: pathCount,
      requiredSampleCount: MIN_MOTION_ATTEMPTS_FOR_DIAGNOSIS,
      hasSufficientData: pathCount >= MIN_MOTION_ATTEMPTS_FOR_DIAGNOSIS,
    },
    pinch_control: {
      skillId: 'pinch_control',
      averageValue: pinchAvg,
      validSampleCount: grabTotals.totalGrabs,
      requiredSampleCount: MIN_GRAB_EVENTS_FOR_PINCH_DIAGNOSIS,
      hasSufficientData: pinchHasSufficient,
    },
  };

  const anySkillSufficient = ALL_TRAINING_SKILLS.some(
    (id) => skillSnapshots[id].hasSufficientData
  );

  if (sessions.length === 0 || (totalRawAttempts === 0 && grabTotals.totalGrabs === 0)) {
    return {
      dataStatus: 'no_data',
      campaignSessionsCount: sessions.length,
      validMotionAttemptsCount: validAttempts.length,
      grabEventsCount: grabTotals.totalGrabs,
      completedTrainingCount,
      skillSnapshots,
      strengths: [],
      weaknesses: [],
      recommendations: [],
      guidanceAr:
        'لا توجد بيانات لعب مسجلة بعد. أكمل جولة واحدة على الأقل في وضع الترميم الأساسي حتى يتمكن النظام من تحليل أدائك الحقيقي واقتراح تمارين مخصصة.',
      guidanceEn:
        'No restoration gameplay has been recorded yet. Complete at least a few piece placements in normal gameplay so Smart Training can diagnose your real metrics.',
    };
  }

  if (!anySkillSufficient) {
    return {
      dataStatus: 'insufficient_data',
      campaignSessionsCount: sessions.length,
      validMotionAttemptsCount: validAttempts.length,
      grabEventsCount: grabTotals.totalGrabs,
      completedTrainingCount,
      skillSnapshots,
      strengths: [],
      weaknesses: [],
      recommendations: [],
      guidanceAr: `البيانات الحالية غير كافية للتشخيص الدقيق (${validAttempts.length} محاولات حركة صالحة من أصل ${MIN_MOTION_ATTEMPTS_FOR_DIAGNOSIS} مطلوبة). أكمل المزيد من محاولات التركيب في اللعبة الأساسية أو جرّب تدريبًا استكشافيًا حرًا.`,
      guidanceEn: `Current telemetry is below the diagnosis threshold (${validAttempts.length}/${MIN_MOTION_ATTEMPTS_FOR_DIAGNOSIS} valid movement attempts recorded). Play a few more placements in normal restoration or explore a free practice drill below.`,
    };
  }

  const weaknesses: TrainingWeakness[] = [];
  const strengths: TrainingSkillId[] = [];

  for (const skillId of ALL_TRAINING_SKILLS) {
    const snap = skillSnapshots[skillId];
    if (!snap.hasSufficientData || snap.averageValue === null) continue;

    const threshold = WEAKNESS_THRESHOLDS[skillId];
    const observedPct = Math.round(snap.averageValue * 100);
    const thresholdPct = Math.round(threshold.moderate * 100);
    const confidence: TrainingWeakness['confidence'] =
      snap.validSampleCount >= 6 ? 'high' : 'medium';

    if (snap.averageValue < threshold.moderate) {
      const severity: TrainingWeakness['severity'] =
        snap.averageValue < threshold.high ? 'high' : 'moderate';
      weaknesses.push({
        skillId,
        severity,
        confidence,
        observedScorePct: observedPct,
        thresholdPct,
        evidenceCount: snap.validSampleCount,
        explanationAr: buildWeaknessExplanationAr(
          skillId,
          observedPct,
          thresholdPct,
          snap.validSampleCount
        ),
        explanationEn: buildWeaknessExplanationEn(
          skillId,
          observedPct,
          thresholdPct,
          snap.validSampleCount
        ),
      });
    } else if (snap.averageValue >= 0.8) {
      strengths.push(skillId);
    }
  }

  // Sort weaknesses from lowest observed ratio relative to threshold first
  weaknesses.sort((a, b) => a.observedScorePct - b.observedScorePct);

  const recommendations: TrainingRecommendation[] = weaknesses.map((w, idx) => {
    const snap = skillSnapshots[w.skillId];
    const diff = chooseDifficulty((snap.averageValue ?? 0.5));
    return buildRecommendationFromBlueprint(
      w.skillId,
      diff,
      idx + 1,
      true,
      w.explanationAr,
      w.explanationEn,
      `بناءً على ${w.evidenceCount} قراءات حقيقية (${w.observedScorePct}%)`,
      `Based on ${w.evidenceCount} recorded samples (${w.observedScorePct}%)`
    );
  });

  // If data is sufficient and no weakness was detected, recommend focused maintenance on the lowest sufficient skill
  if (recommendations.length === 0) {
    const sufficientSkills = ALL_TRAINING_SKILLS.map((id) => skillSnapshots[id]).filter(
      (s): s is TrainingEvidenceMetric & { averageValue: number } =>
        s.hasSufficientData && s.averageValue !== null
    );
    sufficientSkills.sort((a, b) => a.averageValue - b.averageValue);
    const lowest = sufficientSkills[0];
    if (lowest) {
      const pct = Math.round(lowest.averageValue * 100);
      recommendations.push(
        buildRecommendationFromBlueprint(
          lowest.skillId,
          'focused',
          1,
          true,
          `أداؤك المسجّل في جميع المهارات المتاحة قوي، وهذه المهارة حققت ${pct}% ويمكن صقلها للحفاظ على الدقة العالية.`,
          `Your recorded metrics are solid across measured skills; refining this skill (currently ${pct}%) helps sustain high precision.`,
          `قراءات حقيقية متوازنة (${lowest.validSampleCount} عينات، متوسط ${pct}%)`,
          `Balanced baseline (${lowest.validSampleCount} samples, ${pct}% avg)`
        )
      );
    }
  }

  return {
    dataStatus: 'ready',
    campaignSessionsCount: sessions.length,
    validMotionAttemptsCount: validAttempts.length,
    grabEventsCount: grabTotals.totalGrabs,
    completedTrainingCount,
    skillSnapshots,
    strengths,
    weaknesses,
    recommendations,
    guidanceAr:
      weaknesses.length > 0
        ? `تم رصد ${weaknesses.length} مجالات تحتاج إلى تدريب بناءً على بياناتك المسجلة.`
        : 'جميع المهارات المقاسة في مستوى متوازن؛ يمكنك خوض تمارين التركيز الدقيق للحفاظ على مستواك.',
    guidanceEn:
      weaknesses.length > 0
        ? `Detected ${weaknesses.length} targeted skill area(s) for focused training based on your recorded telemetry.`
        : 'All measured skills are above target thresholds; focused maintenance drills are available below.',
  };
}

function buildWeaknessExplanationAr(
  skillId: TrainingSkillId,
  observedPct: number,
  thresholdPct: number,
  count: number
): string {
  switch (skillId) {
    case 'target_accuracy':
      return `متوسط دقة التوجيه ${observedPct}% أقل من الحد المستهدف (${thresholdPct}%) عبر ${count} محاولات مسجلة.`;
    case 'holding_stability':
      return `متوسط ثبات الإمساك ${observedPct}% أقل من الحد المستهدف (${thresholdPct}%) عبر ${count} محاولات مسجلة.`;
    case 'smooth_movement':
      return `متوسط انسيابية الحركة ${observedPct}% أقل من الحد المستهدف (${thresholdPct}%) عبر ${count} محاولات مسجلة.`;
    case 'path_efficiency':
      return `متوسط كفاءة المسار ${observedPct}% أقل من الحد المستهدف (${thresholdPct}%) عبر ${count} محاولات مسجلة.`;
    case 'pinch_control':
      return `معدل نجاح الالتقاط بالإيماءة ${observedPct}% أقل من الحد المستهدف (${thresholdPct}%) عبر ${count} محاولات التقط مسجلة.`;
  }
}

function buildWeaknessExplanationEn(
  skillId: TrainingSkillId,
  observedPct: number,
  thresholdPct: number,
  count: number
): string {
  switch (skillId) {
    case 'target_accuracy':
      return `Average target accuracy (${observedPct}%) is below the ${thresholdPct}% target across ${count} valid attempts.`;
    case 'holding_stability':
      return `Average holding stability (${observedPct}%) is below the ${thresholdPct}% target across ${count} valid attempts.`;
    case 'smooth_movement':
      return `Average movement smoothness (${observedPct}%) is below the ${thresholdPct}% target across ${count} valid attempts.`;
    case 'path_efficiency':
      return `Average path efficiency (${observedPct}%) is below the ${thresholdPct}% target across ${count} valid attempts.`;
    case 'pinch_control':
      return `Grab control reliability (${observedPct}%) is below the ${thresholdPct}% target across ${count} recorded grab attempts.`;
  }
}

export interface TrainingRunComparison {
  previousRunId: string;
  previousScorePct: number;
  currentScorePct: number;
  deltaPct: number;
}

/**
 * Compares the latest run against the most recent PRIOR valid run for the same skill.
 * Returns null if no valid prior run exists (never fabricates comparison claims).
 */
export function buildTrainingRunComparison(
  currentRun: TrainingExerciseRun,
  history: TrainingExerciseRun[]
): TrainingRunComparison | null {
  if (
    !currentRun.metrics.hasSufficientData ||
    currentRun.metrics.primaryScore === null
  ) {
    return null;
  }

  const priorValid = history.find(
    (r) =>
      r.id !== currentRun.id &&
      r.skillId === currentRun.skillId &&
      r.metrics.hasSufficientData &&
      r.metrics.primaryScore !== null
  );

  if (!priorValid || priorValid.metrics.primaryScore === null) {
    return null;
  }

  const currentScorePct = Math.round(currentRun.metrics.primaryScore * 100);
  const previousScorePct = Math.round(priorValid.metrics.primaryScore * 100);

  return {
    previousRunId: priorValid.id,
    previousScorePct,
    currentScorePct,
    deltaPct: currentScorePct - previousScorePct,
  };
}

/**
 * Generates truthful feedback after a training exercise run completes or exits early.
 */
export function buildTrainingFeedback(
  skillId: TrainingSkillId,
  completed: boolean,
  metrics: TrainingExerciseMetrics
): { ar: string; en: string } {
  if (!completed) {
    return {
      ar: `انتهى التمرين مبكراً (${metrics.repsCompleted}/${metrics.repsTarget} تكرارات). أكمل جميع التكرارات لتقييم كامل للمهارة.`,
      en: `Drill ended early (${metrics.repsCompleted}/${metrics.repsTarget} reps). Finish all target reps for a complete skill evaluation.`,
    };
  }

  if (!metrics.hasSufficientData || metrics.primaryScore === null) {
    return {
      ar: 'اكتمل التمرين لكن عينات الحركة المسجلة كانت قصيرة جداً لاستخراج نسبة قياس دقيقة.',
      en: 'Drill completed, though captured movement samples were too brief to compute a reliable skill score.',
    };
  }

  const pct = Math.round(metrics.primaryScore * 100);
  const bp = TRAINING_DRILL_BLUEPRINTS[skillId];

  if (pct >= 80) {
    return {
      ar: `أداء ممتاز في ${bp.titleAr} بنتيجة ${pct}%. التحكم والتناسق الحركي واضحان.`,
      en: `Strong performance in ${bp.titleEn} at ${pct}%. Control and consistency are well aligned.`,
    };
  }

  if (pct >= 65) {
    return {
      ar: `نتيجة متوازنة (${pct}%) في ${bp.titleAr}. تكرار التمرين ببطء أكبر سيعزز الثبات والدقة.`,
      en: `Balanced ${pct}% result in ${bp.titleEn}. Repeating at a slightly calmer pace will sharpen consistency.`,
    };
  }

  return {
    ar: `النتيجة المسجلة ${pct}% في ${bp.titleAr}. جرّب المستوى التأسيسي مع التركيز على مسار هادئ ومحكم.`,
    en: `Recorded ${pct}% in ${bp.titleEn}. Try the Foundational tier and focus on deliberate, steady control.`,
  };
}

/**
 * Computes aggregated TrainingExerciseMetrics across valid completed rep measurements.
 */
export function aggregateRepMetrics(
  skillId: TrainingSkillId,
  repsCompleted: number,
  repsTarget: number,
  repResults: Array<{
    hasSufficientData: boolean;
    targetAccuracy: number | null;
    holdingStability: number | null;
    movementSmoothness: number | null;
    pathEfficiency: number | null;
    pinchReliability: number | null;
    durationMs: number;
  }>
): TrainingExerciseMetrics {
  const validReps = repResults.filter((r) => r.hasSufficientData);
  if (validReps.length === 0) {
    return {
      hasSufficientData: false,
      primaryScore: null,
      targetAccuracy: null,
      holdingStability: null,
      movementSmoothness: null,
      pathEfficiency: null,
      pinchReliability: null,
      averageRepTimeMs:
        repResults.length > 0
          ? Math.round(
              repResults.reduce((s, r) => s + r.durationMs, 0) / repResults.length
            )
          : null,
      repsCompleted,
      repsTarget,
    };
  }

  const targetAccuracy = meanFinite(validReps.map((r) => r.targetAccuracy));
  const holdingStability = meanFinite(validReps.map((r) => r.holdingStability));
  const movementSmoothness = meanFinite(validReps.map((r) => r.movementSmoothness));
  const pathEfficiency = meanFinite(validReps.map((r) => r.pathEfficiency));
  const pinchReliability = meanFinite(validReps.map((r) => r.pinchReliability));
  const averageRepTimeMs = Math.round(
    validReps.reduce((s, r) => s + r.durationMs, 0) / validReps.length
  );

  let primaryScore: number | null = null;
  switch (skillId) {
    case 'target_accuracy':
      primaryScore = targetAccuracy;
      break;
    case 'holding_stability':
      primaryScore = holdingStability;
      break;
    case 'smooth_movement':
      primaryScore = movementSmoothness;
      break;
    case 'path_efficiency':
      primaryScore = pathEfficiency;
      break;
    case 'pinch_control':
      primaryScore = pinchReliability;
      break;
  }

  return {
    hasSufficientData: primaryScore !== null,
    primaryScore,
    targetAccuracy,
    holdingStability,
    movementSmoothness,
    pathEfficiency,
    pinchReliability,
    averageRepTimeMs,
    repsCompleted,
    repsTarget,
  };
}
