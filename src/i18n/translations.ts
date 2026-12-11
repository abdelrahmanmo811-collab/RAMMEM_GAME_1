import type {
  DifficultyLevel,
  Language,
  PieceId,
  TrainingDifficulty,
  TrainingSkillId,
} from '../types/game';

export const PIECE_LABELS: Record<PieceId, { ar: string; en: string }> = {
  forehead: { ar: 'الجبهة والتاج الملكي', en: 'Forehead & Crown' },
  left_eye: { ar: 'العين اليسرى', en: 'Left Eye' },
  right_eye: { ar: 'العين اليمنى', en: 'Right Eye' },
  nose: { ar: 'الأنف الملكي', en: 'Royal Nose' },
  cheeks: { ar: 'الخدان وأجنحة النمس', en: 'Cheeks & Nemes' },
  lower_face: { ar: 'الوجه السفلي واللحية', en: 'Lower Face & Beard' },
};

export const DIFFICULTY_LABELS: Record<DifficultyLevel, { ar: string; en: string }> = {
  assisted: { ar: 'مُيسَّر (دعم مرتفع)', en: 'Assisted' },
  balanced: { ar: 'متوازن', en: 'Balanced' },
  precision: { ar: 'دقيق', en: 'Precision' },
  master: { ar: 'حِرَفي متقدم', en: 'Master Restorer' },
};

export const SKILL_LABELS: Record<TrainingSkillId, { ar: string; en: string }> = {
  target_accuracy: { ar: 'دقة التوجيه', en: 'Target Accuracy' },
  holding_stability: { ar: 'ثبات الإمساك', en: 'Holding Stability' },
  smooth_movement: { ar: 'انسيابية الحركة', en: 'Movement Smoothness' },
  path_efficiency: { ar: 'كفاءة المسار', en: 'Path Efficiency' },
  pinch_control: { ar: 'التحكم بقبضة اليد والإفلات', en: 'Five-Finger Grab & Release' },
};

export const TRAINING_DIFFICULTY_LABELS: Record<
  TrainingDifficulty,
  { ar: string; en: string }
> = {
  foundational: { ar: 'تأسيسي', en: 'Foundational' },
  standard: { ar: 'قياسي', en: 'Standard' },
  focused: { ar: 'دقيق متقدم', en: 'Focused' },
};

export const TRANSLATIONS: Record<
  Language,
  {
    brandTitle: string;
    brandSub: string;
    nav: {
      menu: string;
      howToPlay: string;
      training: string;
      analytics: string;
      settings: string;
      startAction: string;
      mobileMenuOpenLabel: string;
      mobileMenuCloseLabel: string;
    };
    menu: {
      kicker: string;
      headline: string;
      subheadline: string;
      startBtn: string;
      trainingBtn: string;
      howToBtn: string;
      settingsBtn: string;
      analyticsBtn: string;
      langToggle: string;
      specsLine: string;
    };
    intro: {
      title: string;
      story: string;
      missionNote: string;
      beginBtn: string;
      listenBtn: string;
      backBtn: string;
    };
    calibration: {
      title: string;
      subtitle: string;
      requestCameraBtn: string;
      recalibrateBtn: string;
      continueBtn: string;
      useMouseBtn: string;
      statusIdle: string;
      statusRequesting: string;
      statusLoadingModel: string;
      statusReadyNoHand: string;
      statusHandDetected: string;
      statusErrorDenied: string;
      statusErrorNoDevice: string;
      statusErrorGeneric: string;
      pinchTitle: string;
      pinchDesc: string;
      pinchMeterLabel: string;
      pinchTestPrompt: string;
      pinchTestSuccess: string;
      landmarksCount: string;
      handednessLabel: string;
      fiveFingerStatusLabel: string;
      fistVerifiedLabel: string;
      openPalmVerifiedLabel: string;
      fingerNames: {
        thumb: string;
        index: string;
        middle: string;
        ring: string;
        pinky: string;
      };
    };
    handCue: {
      noHand: string;
      handDetected: string;
      readyToGrab: string;
      objectHeld: string;
      readyToRelease: string;
      uncertain: string;
    };
    game: {
      title: string;
      progressLabel: string;
      accuracyLabel: string;
      difficultyLabel: string;
      controlCamera: string;
      controlMouse: string;
      switchToMouse: string;
      switchToCamera: string;
      pause: string;
      resume: string;
      restart: string;
      endSession: string;
      pausedTitle: string;
      pausedSubtitle: string;
      rotateHintCamera: string;
      rotateHintMouse: string;
      grabbedLabel: string;
      hoverHint: string;
      aiReasonPrefix: string;
      narrationLabel: string;
      placeErrorToast: string;
      placeSuccessToast: string;
      cameraLostBanner: string;
    };
    victory: {
      title: string;
      subtitle: string;
      congratsSpeech: string;
      completedLabel: string;
      accuracyLabel: string;
      avgTimeLabel: string;
      stabilityLabel: string;
      finalDifficultyLabel: string;
      viewAnalyticsBtn: string;
      restartBtn: string;
      menuBtn: string;
    };
    dashboard: {
      title: string;
      subtitle: string;
      emptyTitle: string;
      emptyDesc: string;
      playNowBtn: string;
      clearHistoryBtn: string;
      sessionSelector: string;
      latestSession: string;
      sessionLabel: string;
      kpiCompleted: string;
      kpiAccuracy: string;
      kpiAvgTime: string;
      kpiAttempts: string;
      kpiSuccesses: string;
      kpiStability: string;
      chartDifficultyTitle: string;
      chartComparisonTitle: string;
      chartEarlyLabel: string;
      chartLaterLabel: string;
      metricAccuracy: string;
      metricStability: string;
      metricControl: string;
      metricComposite: string;
      aiLogTitle: string;
      noAdjustments: string;
      disclaimer: string;
      backMenuBtn: string;
      motionSectionTitle: string;
      motionSectionSubtitle: string;
      motionScoreLabel: string;
      smoothnessLabel: string;
      holdingStabilityLabel: string;
      pathEfficiencyLabel: string;
      targetAccuracyLabel: string;
      failedAttemptsLabel: string;
      grabStatsLabel: string;
      rotationEventsLabel: string;
      insufficientData: string;
      motionProfileTitle: string;
      formulaCaption: string;
    };
    replay: {
      sectionTitle: string;
      sectionSubtitle: string;
      filterAllPieces: string;
      filterPieceLabel: string;
      attemptListTitle: string;
      attemptPrefix: string;
      noAttemptsInFilter: string;
      sourceCamera: string;
      sourceMouse: string;
      sourceUnknown: string;
      resultSuccess: string;
      resultMiss: string;
      playBtn: string;
      pauseBtn: string;
      restartBtn: string;
      scrubberLabel: string;
      speedLabel: string;
      elapsedLabel: string;
      legendPickup: string;
      legendTarget: string;
      legendRelease: string;
      legendTraveled: string;
      legendRemaining: string;
      briefSampleNotice: string;
      unavailableTitle: string;
      reasonMissingRecording: string;
      reasonEmptyTrajectory: string;
      reasonInsufficientSamples: string;
      reasonInvalidCoordinates: string;
      reasonZeroDuration: string;
      rotationTitle: string;
      rotationInitial: string;
      rotationFinal: string;
      rotationTarget: string;
      rotationError: string;
      rotationAdjustments: string;
      rotationUnavailable: string;
      metricsTitle: string;
      metricPathLength: string;
      metricDirectDistance: string;
      comparisonTitle: string;
      comparisonSubtitle: string;
      comparisonModeOverlay: string;
      comparisonModeSideBySide: string;
      comparisonFirstLabel: string;
      comparisonLastLabel: string;
      comparisonSelectPrompt: string;
      comparisonNoAttempts: string;
      comparisonSingleAttempt: string;
      comparisonInsufficientValid: string;
      comparisonMetricLabel: string;
      comparisonDeltaLabel: string;
      comparisonDurationLabel: string;
      comparisonResultLabel: string;
    };
    howTo: {
      title: string;
      step1Title: string;
      step1Desc: string;
      step2Title: string;
      step2Desc: string;
      step3Title: string;
      step3Desc: string;
      step4Title: string;
      step4Desc: string;
      mouseTitle: string;
      mouseDesc: string;
      closeBtn: string;
    };
    settings: {
      title: string;
      languageLabel: string;
      voiceLabel: string;
      sfxLabel: string;
      musicLabel: string;
      wristRotateLabel: string;
      wristRotateDesc: string;
      controlModeLabel: string;
      resetDataBtn: string;
      resetDone: string;
      closeBtn: string;
    };
    speech: {
      gameStart: string;
      placeSuccess: string;
      placeError: string;
      difficultyUp: string;
      difficultyDown: string;
      victory: string;
    };
    training: {
      title: string;
      subtitle: string;
      backMenuBtn: string;
      openDashboardBtn: string;
      playNormalBtn: string;
      inputModeLabel: string;
      cameraBtn: string;
      mouseBtn: string;
      statusNoDataLabel: string;
      statusInsufficientLabel: string;
      statusReadyLabel: string;
      recommendedTitle: string;
      recommendedSubtitle: string;
      noRecommendationsDesc: string;
      allDrillsTitle: string;
      allDrillsSubtitle: string;
      freePracticeNotice: string;
      evidenceLabel: string;
      samplesProgressLabel: string;
      insufficientSkillData: string;
      noSkillData: string;
      difficultyLabel: string;
      repsLabel: string;
      durationLabel: string;
      startDrillBtn: string;
      arenaPauseBtn: string;
      arenaResumeBtn: string;
      arenaRestartBtn: string;
      arenaFinishEarlyBtn: string;
      arenaBackHubBtn: string;
      arenaPausedTitle: string;
      arenaPausedDesc: string;
      arenaProgressLabel: string;
      arenaModeCamera: string;
      arenaModeMouse: string;
      arenaHandReady: string;
      arenaHandMissing: string;
      arenaPinchActive: string;
      arenaBriefMoveToast: string;
      arenaStayInsideToast: string;
      arenaHoldSteadyPrompt: string;
      arenaDropResetToast: string;
      summaryCompletedLabel: string;
      summaryExitedEarlyLabel: string;
      summaryPrimaryScoreLabel: string;
      summaryRepsLabel: string;
      summaryAvgTimeLabel: string;
      summaryComparisonTitle: string;
      summaryNoPriorRun: string;
      summaryImprovedBy: string;
      summaryLowerBy: string;
      summarySameScore: string;
      summaryNextRecommendedBtn: string;
      summaryRetryBtn: string;
      summaryBackHubBtn: string;
      dashboardSectionTitle: string;
      dashboardSectionSubtitle: string;
      dashboardStateNoData: string;
      dashboardStateInsufficient: string;
      dashboardStateReady: string;
      dashboardCompletedCount: string;
      dashboardTotalRunsCount: string;
      dashboardStrengthsLabel: string;
      dashboardWeaknessesLabel: string;
      dashboardNoneDetected: string;
      dashboardChartTitle: string;
      dashboardChartInsufficient: string;
      dashboardHistoryTitle: string;
      dashboardHistoryEmpty: string;
      dashboardClearHistoryBtn: string;
      dashboardGoTrainingBtn: string;
      dashboardNextStepsTitle: string;
      dashboardDisclaimer: string;
      sfxLabel: string;
      muteSfxLabel: string;
      unmuteSfxLabel: string;
      muteVoiceLabel: string;
      unmuteVoiceLabel: string;
    };
  }
> = {
  ar: {
    brandTitle: 'رَمِّم',
    brandSub: 'RAMMEM',
    nav: {
      menu: 'الرئيسية',
      howToPlay: 'طريقة اللعب',
      training: 'التدريب الذكي',
      analytics: 'التحليلات',
      settings: 'الإعدادات',
      startAction: 'ابدأ الترميم',
      mobileMenuOpenLabel: 'فتح قائمة التنقل',
      mobileMenuCloseLabel: 'إغلاق قائمة التنقل',
    },
    menu: {
      kicker: 'تجربة ترميم تراثية تفاعلية بتتبع اليد',
      headline: 'استعد مجد القناع الملكي بيديك',
      subheadline:
        'اجمع القطع الست المكسورة لقناع الفرعون الذهبي عبر تتبع حركة اليد بالذكاء الاصطناعي في الوقت الحقيقي أو باستخدام الفأرة.',
      startBtn: 'ابدأ الترميم',
      trainingBtn: 'التدريب الذكي',
      howToBtn: 'طريقة اللعب',
      settingsBtn: 'الإعدادات',
      analyticsBtn: 'لوحة الأداء',
      langToggle: 'English',
      specsLine: 'تتبع ٢١ نقطة لليد · صعوبة تكيفية ذكية · تحليلات حقيقية',
    },
    intro: {
      title: 'نداء حارس التراث',
      story:
        'أنت حارس التراث المصري. تعرّض قناع ملكي عريق للتلف والانقسام إلى ست قطع أثرية. مهمتك أن تعيد تركيبه بيديك وتُعيد إليه بهاءه الذهبي الخالد.',
      missionNote:
        'أغلق أصابع يدك الخمسة في قبضة طبيعية لالتقاط القطع، وحرّك يدك نحو القناع ثم افتح كفّك بالكامل لإفلاتها في مكانها الصحيح.',
      beginBtn: 'الانتقال إلى معايرة الكاميرا',
      listenBtn: 'استماع للسرد الصوتي',
      backBtn: 'العودة للرئيسية',
    },
    calibration: {
      title: 'معايرة الكاميرا وتتبع اليد الخمسية',
      subtitle:
        'وجّه يدك أمام الكاميرا في إضاءة واضحة للتحقق من التقاط ٢١ نقطة مفصلية للأصابع الخمسة وتجربة إغلاق القبضة وفتح الكف.',
      requestCameraBtn: 'تفعيل الكاميرا',
      recalibrateBtn: 'إعادة المعايرة',
      continueBtn: 'ابدأ الترميم الآن',
      useMouseBtn: 'المتابعة باستخدام الفأرة',
      statusIdle: 'في انتظار تفعيل الكاميرا أو اختيار وضع الفأرة',
      statusRequesting: 'جارٍ طلب إذن الوصول إلى الكاميرا...',
      statusLoadingModel: 'جارٍ تحميل نموذج MediaPipe لتتبع اليد...',
      statusReadyNoHand: 'الكاميرا نشطة — أظهر يدك كاملة أمام العدسة',
      statusHandDetected: 'تم رصد اليد بنجاح — تتبع ٢١ نقطة للأصابع الخمسة نشط',
      statusErrorDenied:
        'تم رفض إذن الكاميرا. يمكنك منح الإذن من إعدادات المتصفح أو اللعب مباشرة باستخدام الفأرة.',
      statusErrorNoDevice:
        'لم يتم العثور على كاميرا متصلة. يمكنك المتابعة باستخدام الفأرة.',
      statusErrorGeneric:
        'تعذّر تشغيل الكاميرا. يمكنك إعادة المحاولة أو اللعب باستخدام الفأرة.',
      pinchTitle: 'اختبار القبضة الخمسية وفتح الكف',
      pinchDesc:
        'أغلق أصابعك الخمسة (الإبهام، السبابة، الوسطى، البنصر، الخنصر) في قبضة طبيعية للالتقاط، ثم افتح كفّك بالكامل لإفلات القطعة.',
      pinchMeterLabel: 'مؤشر إغلاق القبضة الكاملة',
      pinchTestPrompt: 'أغلق قبضتك بالكامل ثم افتح كفّك بالكامل للتحقق من الاستجابة',
      pinchTestSuccess: 'تم التحقق من قبضة اليد الخمسية وفتح الكف — جاهز للترميم',
      landmarksCount: 'النقاط المرصودة',
      handednessLabel: 'اليد المرصودة',
      fiveFingerStatusLabel: 'تتبع الأصابع الخمسة',
      fistVerifiedLabel: 'تم تأكيد القبضة (الالتقاط)',
      openPalmVerifiedLabel: 'تم تأكيد الكف المفتوح (الإفلات)',
      fingerNames: {
        thumb: 'الإبهام',
        index: 'السبابة',
        middle: 'الوسطى',
        ring: 'البنصر',
        pinky: 'الخنصر',
      },
    },
    handCue: {
      noHand: 'لم يتم رصد اليد',
      handDetected: 'تم رصد اليد',
      readyToGrab: 'جاهز للالتقاط',
      objectHeld: 'القطعة ممسوكة',
      readyToRelease: 'جاهز للإفلات',
      uncertain: 'الإيماءة غير واضحة',
    },
    game: {
      title: 'منضدة الترميم الملكية',
      progressLabel: 'القطع المستعادة',
      accuracyLabel: 'الدقة',
      difficultyLabel: 'مستوى الصعوبة',
      controlCamera: 'تتبع اليد',
      controlMouse: 'الفأرة',
      switchToMouse: 'التبديل للفأرة',
      switchToCamera: 'التبديل للكاميرا',
      pause: 'إيقاف مؤقت',
      resume: 'استئناف',
      restart: 'إعادة البدء',
      endSession: 'إنهاء وعرض التحليلات',
      pausedTitle: 'الترميم متوقف مؤقتاً',
      pausedSubtitle: 'يمكنك استئناف الجلسة أو بدء جلسة جديدة.',
      rotateHintCamera: 'أدِر المعصم بلطف أو اضغط Q / E لتدوير القطعة',
      rotateHintMouse: 'اسحب القطعة بالفأرة · استخدم Q / E أو عجلة الفأرة للتدوير',
      grabbedLabel: 'قطعة ممسوكة',
      hoverHint: 'أغلق قبضتك الكاملة أو اضغط لالتقاط القطعة الذهبية',
      aiReasonPrefix: 'تكيّف الذكاء الاصطناعي:',
      narrationLabel: 'الراوي',
      placeErrorToast: 'الموضع غير دقيق بعد — حاول محاذاة الحواف الذهبية',
      placeSuccessToast: 'تم تثبيت القطعة الأثرية بنجاح',
      cameraLostBanner: 'انقطع اتصال الكاميرا — تم التبديل التلقائي للفأرة دون فقدان تقدمك',
    },
    victory: {
      title: 'مذهل! لقد عاد القناع إلى مجده من جديد!',
      subtitle: 'اكتمل ترميم القطع الست للقناع الملكي الذهبي بدقة وتفانٍ.',
      congratsSpeech: 'مذهل! لقد عاد القناع إلى مجده من جديد!',
      completedLabel: 'القطع المستعادة',
      accuracyLabel: 'نسبة الدقة',
      avgTimeLabel: 'متوسط زمن القطعة',
      stabilityLabel: 'ثبات الحركة',
      finalDifficultyLabel: 'المستوى التكيفي النهائي',
      viewAnalyticsBtn: 'عرض لوحة الأداء والتحليلات',
      restartBtn: 'بدء جلسة ترميم جديدة',
      menuBtn: 'العودة للرئيسية',
    },
    dashboard: {
      title: 'لوحة تحليل الأداء والذكاء التكيفي',
      subtitle:
        'تحليلات حقيقية مسجّلة من جلسات الترميم الفعلية دون أي بيانات مصطنعة.',
      emptyTitle: 'لا توجد جلسات مسجّلة بعد',
      emptyDesc:
        'أكمل محاولات ترميم في اللعبة لتظهر هنا رسوم Chart.js ومقارنات الأداء الفعلية.',
      playNowBtn: 'ابدأ أول جلسة',
      clearHistoryBtn: 'مسح السجل المحلي',
      sessionSelector: 'اختر الجلسة',
      latestSession: 'أحدث جلسة',
      sessionLabel: 'جلسة',
      kpiCompleted: 'القطع المكتملة',
      kpiAccuracy: 'نسبة الدقة',
      kpiAvgTime: 'متوسط زمن التركيب',
      kpiAttempts: 'إجمالي المحاولات',
      kpiSuccesses: 'المحاولات الناجحة',
      kpiStability: 'درجة ثبات الحركة',
      chartDifficultyTitle: 'تطور الأداء ومستوى الصعوبة عبر المحاولات',
      chartComparisonTitle: 'مقارنة المحاولات المبكرة مقابل المتأخرة',
      chartEarlyLabel: 'المحاولات المبكرة',
      chartLaterLabel: 'المحاولات المتأخرة',
      metricAccuracy: 'الدقة %',
      metricStability: 'الثبات %',
      metricControl: 'التحكم %',
      metricComposite: 'الدرجة التكيفية %',
      aiLogTitle: 'سجل قرارات التكيّف الذكي',
      noAdjustments: 'حافظ الأداء على استقرار المستوى دون الحاجة لتعديلات.',
      disclaimer:
        'تنويه: رَمِّم نموذج تجريبي تفاعلي للترميم الرقمي ولا يُقدّم تشخيصاً طبياً أو ادعاءات علاجية.',
      backMenuBtn: 'العودة للرئيسية',
      motionSectionTitle: 'الذكاء الحركي وتفسير الأداء',
      motionSectionSubtitle:
        'تحليل جودة الحركة من المسار الفعلي المسجّل أثناء الالتقاط والتحريك والتثبيت.',
      motionScoreLabel: 'مؤشر الأداء الحركي',
      smoothnessLabel: 'سلاسة الحركة',
      holdingStabilityLabel: 'ثبات الإمساك',
      pathEfficiencyLabel: 'كفاءة المسار',
      targetAccuracyLabel: 'دقة الهدف',
      failedAttemptsLabel: 'محاولات غير مكتملة',
      grabStatsLabel: 'الالتقاط (ناجح / فاشل)',
      rotationEventsLabel: 'تعديلات التدوير',
      insufficientData: 'بيانات حركة غير كافية',
      motionProfileTitle: 'توزيع مقاييس الذكاء الحركي',
      formulaCaption:
        'المعادلة: 0.30 دقة الهدف + 0.25 ثبات الإمساك + 0.25 التحكم في الحركة + 0.20 كفاءة الزمن',
    },
    replay: {
      sectionTitle: 'إعادة تشغيل الحركة والتحليل البصري للمسار',
      sectionSubtitle:
        'استعراض المسار الحقيقي لحركة اليد أو الفأرة وزاوية القطعة عبر الزمن من البيانات المسجّلة فعلياً.',
      filterAllPieces: 'كل القطع',
      filterPieceLabel: 'تصفية حسب القطعة',
      attemptListTitle: 'سجل المحاولات القابلة للاستعراض',
      attemptPrefix: 'محاولة',
      noAttemptsInFilter: 'لا توجد محاولات مسجّلة لهذه القطعة في هذه الجلسة.',
      sourceCamera: 'تتبع اليد',
      sourceMouse: 'الفأرة',
      sourceUnknown: 'غير محدد',
      resultSuccess: 'تثبيت صحيح',
      resultMiss: 'محاولة غير مكتملة',
      playBtn: 'تشغيل',
      pauseBtn: 'إيقاف مؤقت',
      restartBtn: 'إعادة من البداية',
      scrubberLabel: 'شريط التمرير الزمني لإعادة الحركة',
      speedLabel: 'سرعة التشغيل',
      elapsedLabel: 'الزمن المنقضي',
      legendPickup: 'الالتقاط',
      legendTarget: 'الهدف',
      legendRelease: 'الإفلات',
      legendTraveled: 'المسار المقطوع',
      legendRemaining: 'المسار الكامل',
      briefSampleNotice:
        'ملاحظة: مسار قصير بنقاط محدودة — يُعرض المسار الفعلي المتاح بينما مقاييس السلاسة التفصيلية غير متاحة.',
      unavailableTitle: 'إعادة الحركة غير متاحة لهذه المحاولة',
      reasonMissingRecording:
        'هذه المحاولة من جلسة سابقة لا تحتوي على سجل مسار حركة محفوظ.',
      reasonEmptyTrajectory:
        'لا توجد نقاط مسار مسجّلة لهذه المحاولة.',
      reasonInsufficientSamples:
        'تم تسجيل نقطة واحدة فقط؛ يلزم نقطتان على الأقل لرسم وإعادة تشغيل المسار.',
      reasonInvalidCoordinates:
        'تعذّر التحقق من إحداثيات المسار المسجّلة لهذه المحاولة.',
      reasonZeroDuration:
        'مدّة السحب المسجّلة تساوي صفراً؛ لا يوجد امتداد زمني للتشغيل المتحرّك.',
      rotationTitle: 'تطور زاوية الدوران',
      rotationInitial: 'البداية',
      rotationFinal: 'النهاية',
      rotationTarget: 'الهدف',
      rotationError: 'الخطأ الزاوي',
      rotationAdjustments: 'تعديلات التدوير',
      rotationUnavailable:
        'بيانات التدوير التفصيلية غير متوفرة لهذا السجل.',
      metricsTitle: 'مؤشرات المحاولة المختارة',
      metricPathLength: 'طول المسار الفعلي',
      metricDirectDistance: 'المسافة المباشرة',
      comparisonTitle: 'مقارنة المحاولة الأولى مقابل الأخيرة لنفس القطعة',
      comparisonSubtitle:
        'مقارنة موضوعية بين أول وآخر مسار صالح مسجّل للقطعة داخل هذه الجلسة.',
      comparisonModeOverlay: 'عرض متراكب',
      comparisonModeSideBySide: 'جنباً إلى جنب',
      comparisonFirstLabel: 'المحاولة الأولى',
      comparisonLastLabel: 'المحاولة الأخيرة',
      comparisonSelectPrompt:
        'اختر قطعة محددة من القائمة لعرض مقارنة المحاولة الأولى مقابل الأخيرة.',
      comparisonNoAttempts:
        'لا توجد محاولات لهذه القطعة في الجلسة المحددة.',
      comparisonSingleAttempt:
        'تتطلب المقارنة محاولتين صالحتين على الأقل لنفس القطعة؛ توجد محاولة واحدة فقط حتى الآن.',
      comparisonInsufficientValid:
        'لا توجد محاولتان ببيانات مسار كاملة صالحة للمقارنة لهذه القطعة.',
      comparisonMetricLabel: 'المقياس',
      comparisonDeltaLabel: 'الفارق',
      comparisonDurationLabel: 'المدة الزمنية',
      comparisonResultLabel: 'النتيجة',
    },
    howTo: {
      title: 'دليل الترميم والتحكم بقبضة اليد',
      step1Title: '١. أغلق قبضة اليد للالتقاط',
      step1Desc:
        'حرّك المؤشر فوق أي قطعة مكسورة ثم أغلق أصابعك الخمسة في قبضة طبيعية لإمساكها.',
      step2Title: '٢. حافظ على القبضة وانقل القطعة',
      step2Desc:
        'أبقِ قبضة يدك مغلقة وحرّك يدك نحو الموقع المطابق في القناع المركزي.',
      step3Title: '٣. التدوير والمحاذاة',
      step3Desc:
        'يمكنك تدوير المعصم برفق (أو استخدام مفتاحَي Q و E) لمحاذاة زاوية القطعة.',
      step4Title: '٤. افتح كفّك بالكامل للإفلات',
      step4Desc:
        'افتح أصابعك الخمسة بوضوح عندما يتوهج الموضع المستهدف باللون الفيروزي والذهبي لتثبيتها.',
      mouseTitle: 'التحكم البديل بالفأرة',
      mouseDesc:
        'اضغط مع الاستمرار لسحب القطعة، واستخدم عجلة الفأرة أو Q/E لتدويرها في حال عدم توفر الكاميرا.',
      closeBtn: 'فهمت، إغلاق',
    },
    settings: {
      title: 'إعدادات التجربة',
      languageLabel: 'لغة الواجهة والسرد',
      voiceLabel: 'السرد الصوتي (Web Speech API)',
      sfxLabel: 'المؤثرات الصوتية للترميم',
      musicLabel: 'الموسيقى المحيطية الهادئة',
      wristRotateLabel: 'تدوير القطعة بحركة المعصم',
      wristRotateDesc: 'تفعيل تدوير القطع الممسوكة عبر إمالة المعصم أمام الكاميرا',
      controlModeLabel: 'نمط التحكم الافتراضي',
      resetDataBtn: 'حذف جميع الجلسات المحفوظة',
      resetDone: 'تم مسح السجل المحلي بنجاح',
      closeBtn: 'حفظ وإغلاق',
    },
    speech: {
      gameStart: 'أهلاً بك يا حارس التراث، مهمتك إعادة القناع إلى مجده.',
      placeSuccess: 'أحسنت! لقد استعدت جزءاً من هذا الكنز التاريخي.',
      placeError: 'لا بأس، حاول مرة أخرى.',
      difficultyUp: 'لقد لاحظنا تحسناً في أدائك، سنزيد التحدي قليلاً.',
      difficultyDown: 'سنزيد من المساعدة البصرية والدقة لتسهيل الترميم.',
      victory: 'مذهل! لقد عاد القناع إلى مجده من جديد!',
    },
    training: {
      title: 'مركز التدريب الذكي المخصص',
      subtitle:
        'تمارين حركية معزولة تُبنى من بيانات أدائك الفعلية في الترميم دون التأثير على تقدم اللعبة الأساسية.',
      backMenuBtn: 'العودة للرئيسية',
      openDashboardBtn: 'سجل تقدم التدريب',
      playNormalBtn: 'ابدأ جولة ترميم أساسية',
      inputModeLabel: 'أسلوب التحكم بالتمرين',
      cameraBtn: 'الكاميرا وتتبع اليد',
      mouseBtn: 'الفأرة',
      statusNoDataLabel: 'لا توجد بيانات كافية بعد',
      statusInsufficientLabel: 'بيانات أولية غير مكتملة للتشخيص',
      statusReadyLabel: 'تشخيص مبني على بيانات مسجلة',
      recommendedTitle: 'التوصيات المخصصة لك',
      recommendedSubtitle:
        'مُرتّبة حسب الأولوية بناءً على القياسات الفعلية التي رصدها النظام في جلساتك.',
      noRecommendationsDesc:
        'لن يختلق النظام نقاط ضعف غير موجودة. أكمل محاولات تركيب كافية في اللعب الأساسي لتظهر التوصيات المخصصة هنا.',
      allDrillsTitle: 'مختبر المهارات والتمارين التفاعلية',
      allDrillsSubtitle:
        'اختر أي مهارة ومستوى صعوبة لخوض تمرين تفاعلي مع قياس فوري للمؤشرات.',
      freePracticeNotice:
        'ملاحظة: التمارين أدناه متاحة كممارسة استكشافية حرة، وليست توصية تشخيصية ما لم تتوفر بيانات لعب كافية.',
      evidenceLabel: 'الأساس القياسي',
      samplesProgressLabel: 'العينات الصالحة',
      insufficientSkillData: 'بيانات غير كافية',
      noSkillData: 'لا توجد بيانات',
      difficultyLabel: 'مستوى التمرين',
      repsLabel: 'التكرارات',
      durationLabel: 'المدة المقدرة',
      startDrillBtn: 'ابدأ التمرين',
      arenaPauseBtn: 'إيقاف مؤقت',
      arenaResumeBtn: 'استئناف',
      arenaRestartBtn: 'إعادة التمرين',
      arenaFinishEarlyBtn: 'إنهاء مبكر',
      arenaBackHubBtn: 'العودة لمركز التدريب',
      arenaPausedTitle: 'التمرين متوقف مؤقتاً',
      arenaPausedDesc: 'يمكنك متابعة التمرين أو إعادته أو العودة إلى مركز التدريب بأمان.',
      arenaProgressLabel: 'التكرار',
      arenaModeCamera: 'تتبع اليد',
      arenaModeMouse: 'الفأرة',
      arenaHandReady: 'تم رصد اليد',
      arenaHandMissing: 'لم يتم رصد اليد',
      arenaPinchActive: 'القطعة ممسوكة (قبضة مغلقة)',
      arenaBriefMoveToast: 'الحركة قصيرة جداً — اسحب القطعة بتمهّل حتى الهدف.',
      arenaStayInsideToast: 'اقترب أكثر من الهدف ثم أفلت أو حافظ على الثبات.',
      arenaHoldSteadyPrompt: 'أبقِ النواة ثابتة داخل الحلقة حتى يكتمل المؤشر...',
      arenaDropResetToast: 'انقطع الإمساك قبل الوصول — أعد المحاولة من حلقة البداية.',
      summaryCompletedLabel: 'تمرين مكتمل',
      summaryExitedEarlyLabel: 'إنهاء مبكر قبل الإتمام',
      summaryPrimaryScoreLabel: 'النتيجة الأساسية المقاسة',
      summaryRepsLabel: 'التكرارات المنجزة',
      summaryAvgTimeLabel: 'متوسط زمن التكرار',
      summaryComparisonTitle: 'مقارنة مع آخر جلسة تدريب صالحة لنفس المهارة',
      summaryNoPriorRun:
        'هذه أول محاولة صالحة مسجلة لهذه المهارة؛ أكمل محاولة أخرى لاحقاً لمقارنة التقدم.',
      summaryImprovedBy: 'تحسن بمقدار',
      summaryLowerBy: 'انخفاض بمقدار',
      summarySameScore: 'ثبات عند نفس النسبة المسجلة سابقاً',
      summaryNextRecommendedBtn: 'الانتقال للتمرين الموصى به التالي',
      summaryRetryBtn: 'تكرار نفس التمرين',
      summaryBackHubBtn: 'العودة إلى مركز التدريب',
      dashboardSectionTitle: 'تقدم التدريب الذكي وسجل التمارين',
      dashboardSectionSubtitle:
        'سجل مستقل لنتائج التمارين المخصصة وتطور المهارات عبر الوقت دون خلطه بإحصائيات الجلسات الأساسية.',
      dashboardStateNoData: 'لا توجد جلسات تدريب مسجلة بعد',
      dashboardStateInsufficient: 'تتوفر بيانات جزئية — بعض التمارين أُنهيت مبكراً أو بعينات قصيرة',
      dashboardStateReady: 'قياسات تدريب صالحة متاحة',
      dashboardCompletedCount: 'التمارين المكتملة',
      dashboardTotalRunsCount: 'إجمالي محاولات التدريب',
      dashboardStrengthsLabel: 'نقاط القوة المرصودة (من اللعب)',
      dashboardWeaknessesLabel: 'مجالات التركيز المرصودة',
      dashboardNoneDetected: 'لا يوجد تشخيص مؤكد حتى الآن',
      dashboardChartTitle: 'تطور نتائج التدريب عبر الجلسات الصالحة',
      dashboardChartInsufficient:
        'أكمل تمريناً واحداً على الأقل ببيانات حركة صالحة لعرض منحنى تقدم التدريب.',
      dashboardHistoryTitle: 'سجل التمارين المنفذة',
      dashboardHistoryEmpty: 'لم يتم تنفيذ أي تمرين تدريب ذكي حتى الآن.',
      dashboardClearHistoryBtn: 'مسح سجل التدريب فقط',
      dashboardGoTrainingBtn: 'فتح مركز التدريب الذكي',
      dashboardNextStepsTitle: 'الخطوة التالية المقترحة',
      dashboardDisclaimer:
        'ملاحظة: نتائج التدريب تعكس فقط التمارين والتفاعلات المسجلة فعلياً ولا تمثل تقييماً طبياً.',
      sfxLabel: 'المؤثرات',
      muteSfxLabel: 'كتم المؤثرات الصوتية',
      unmuteSfxLabel: 'تفعيل المؤثرات الصوتية',
      muteVoiceLabel: 'كتم السرد الصوتي',
      unmuteVoiceLabel: 'تفعيل السرد الصوتي',
    },
  },
  en: {
    brandTitle: 'RAMMEM',
    brandSub: 'رَمِّم',
    nav: {
      menu: 'Main Menu',
      howToPlay: 'How to Play',
      training: 'Smart Training',
      analytics: 'Analytics',
      settings: 'Settings',
      startAction: 'Start Restoration',
      mobileMenuOpenLabel: 'Open navigation menu',
      mobileMenuCloseLabel: 'Close navigation menu',
    },
    menu: {
      kicker: 'Interactive Heritage Restoration via Hand Tracking',
      headline: 'Restore the Royal Golden Mask with Your Hands',
      subheadline:
        'Reassemble the six fractured pieces of the ancient pharaoh funerary mask using real-time AI webcam hand gestures or mouse control.',
      startBtn: 'Start Restoration',
      trainingBtn: 'Smart Training',
      howToBtn: 'How to Play',
      settingsBtn: 'Settings',
      analyticsBtn: 'Performance Dashboard',
      langToggle: 'العربية',
      specsLine: '21-Landmark Hand Tracking · Adaptive AI Difficulty · Real Analytics',
    },
    intro: {
      title: 'Call of the Heritage Guardian',
      story:
        'You are the Guardian of Egyptian Heritage. An ancient royal mask has been damaged. Your mission is to restore it using your hands and bring its golden glory back.',
      missionNote:
        'Close all five fingers into a natural fist to pick up each golden fragment, carry it into the royal silhouette, and open all five fingers into a wide palm to release it.',
      beginBtn: 'Continue to Camera Calibration',
      listenBtn: 'Play Voice Narration',
      backBtn: 'Back to Menu',
    },
    calibration: {
      title: 'Camera & Five-Finger Hand Calibration',
      subtitle:
        'Hold your hand in clear lighting in front of your webcam to verify 21-landmark detection across all five fingers and test fist-grab and open-palm release.',
      requestCameraBtn: 'Enable Webcam',
      recalibrateBtn: 'Recalibrate',
      continueBtn: 'Begin Restoration',
      useMouseBtn: 'Continue with Mouse Control',
      statusIdle: 'Waiting for webcam permission or mouse mode selection',
      statusRequesting: 'Requesting webcam access...',
      statusLoadingModel: 'Loading MediaPipe Hand Landmarker...',
      statusReadyNoHand: 'Camera active — show your full hand clearly to the lens',
      statusHandDetected: 'Hand detected — 21-landmark five-finger tracking active',
      statusErrorDenied:
        'Camera permission was denied. You can allow access in browser settings or play immediately with mouse control.',
      statusErrorNoDevice:
        'No webcam device found. You can continue smoothly using mouse control.',
      statusErrorGeneric:
        'Unable to initialize camera stream. Retry or continue with mouse control.',
      pinchTitle: 'Five-Finger Fist & Open-Palm Check',
      pinchDesc:
        'Close all five fingers (thumb, index, middle, ring, pinky) into a natural fist to grab, then extend all five fingers into a clear open palm to release.',
      pinchMeterLabel: 'Full-Hand Fist Closure',
      pinchTestPrompt: 'Close all 5 fingers into a fist, then open your full palm to verify',
      pinchTestSuccess: 'Full five-finger grab and open-palm release verified — ready for restoration',
      landmarksCount: 'Landmarks Tracked',
      handednessLabel: 'Detected Hand',
      fiveFingerStatusLabel: 'Five-Finger Tracking',
      fistVerifiedLabel: 'Closed Fist (Grab)',
      openPalmVerifiedLabel: 'Open Palm (Release)',
      fingerNames: {
        thumb: 'Thumb',
        index: 'Index',
        middle: 'Middle',
        ring: 'Ring',
        pinky: 'Pinky',
      },
    },
    handCue: {
      noHand: 'Hand not detected',
      handDetected: 'Hand detected',
      readyToGrab: 'Ready to grab',
      objectHeld: 'Object held',
      readyToRelease: 'Ready to release',
      uncertain: 'Gesture uncertain',
    },
    game: {
      title: 'Royal Restoration Workbench',
      progressLabel: 'Pieces Restored',
      accuracyLabel: 'Accuracy',
      difficultyLabel: 'Adaptive Level',
      controlCamera: 'Hand Tracking',
      controlMouse: 'Mouse Control',
      switchToMouse: 'Switch to Mouse',
      switchToCamera: 'Switch to Camera',
      pause: 'Pause',
      resume: 'Resume',
      restart: 'Restart',
      endSession: 'Finish & Analytics',
      pausedTitle: 'Restoration Paused',
      pausedSubtitle: 'Resume your current session or restart a fresh restoration.',
      rotateHintCamera: 'Tilt your wrist gently or press Q / E to rotate the piece',
      rotateHintMouse: 'Drag to move · Scroll wheel or press Q / E to rotate',
      grabbedLabel: 'Holding Piece',
      hoverHint: 'Close all 5 fingers into a fist (or click-drag) to pick up a fragment',
      aiReasonPrefix: 'Adaptive AI:',
      narrationLabel: 'Narrator',
      placeErrorToast: 'Not aligned yet — match the golden silhouette and try again',
      placeSuccessToast: 'Artifact fragment locked into place',
      cameraLostBanner: 'Webcam disconnected — switched seamlessly to mouse control',
    },
    victory: {
      title: 'Magnificent! The Mask Has Returned to Glory!',
      subtitle:
        'All six ancient fragments of the golden pharaoh mask have been restored.',
      congratsSpeech: 'Magnificent! The mask has returned to glory once again!',
      completedLabel: 'Completed Pieces',
      accuracyLabel: 'Accuracy',
      avgTimeLabel: 'Avg. Placement Time',
      stabilityLabel: 'Movement Stability',
      finalDifficultyLabel: 'Final Adaptive Level',
      viewAnalyticsBtn: 'Open Performance Dashboard',
      restartBtn: 'Start New Restoration',
      menuBtn: 'Return to Main Menu',
    },
    dashboard: {
      title: 'Performance & Adaptive AI Analytics',
      subtitle:
        'Real telemetry recorded directly from your completed and active restoration sessions.',
      emptyTitle: 'No Recorded Sessions Yet',
      emptyDesc:
        'Complete restoration attempts in the game to populate real Chart.js metrics and early-vs-late comparisons.',
      playNowBtn: 'Start First Session',
      clearHistoryBtn: 'Clear Local History',
      sessionSelector: 'Select Session',
      latestSession: 'Latest Session',
      sessionLabel: 'Session',
      kpiCompleted: 'Completed Pieces',
      kpiAccuracy: 'Accuracy',
      kpiAvgTime: 'Avg. Placement Time',
      kpiAttempts: 'Total Attempts',
      kpiSuccesses: 'Successful Attempts',
      kpiStability: 'Movement Stability',
      chartDifficultyTitle: 'Performance Score & Difficulty Progression',
      chartComparisonTitle: 'Early Attempts vs. Later Attempts',
      chartEarlyLabel: 'Early Attempts',
      chartLaterLabel: 'Later Attempts',
      metricAccuracy: 'Accuracy %',
      metricStability: 'Stability %',
      metricControl: 'Control %',
      metricComposite: 'Adaptive Score %',
      aiLogTitle: 'Adaptive Difficulty Change Log',
      noAdjustments: 'Performance remained steady within the active difficulty band.',
      disclaimer:
        'Note: RAMMEM is an experimental interactive prototype and does not provide medical diagnosis or clinical claims.',
      backMenuBtn: 'Back to Main Menu',
      motionSectionTitle: 'Motion Intelligence & Trajectory Analysis',
      motionSectionSubtitle:
        'Explainable motion quality derived strictly from recorded pickup, drag, and placement trajectories.',
      motionScoreLabel: 'Motion Performance Score',
      smoothnessLabel: 'Movement Smoothness',
      holdingStabilityLabel: 'Holding Stability',
      pathEfficiencyLabel: 'Path Efficiency',
      targetAccuracyLabel: 'Target Accuracy',
      failedAttemptsLabel: 'Failed Placements',
      grabStatsLabel: 'Grabs (Success / Failed)',
      rotationEventsLabel: 'Rotation Adjustments',
      insufficientData: 'Insufficient movement data',
      motionProfileTitle: 'Motion Intelligence Breakdown',
      formulaCaption:
        'Formula: 0.30 Target Accuracy + 0.25 Holding Stability + 0.25 Movement Control + 0.20 Time Efficiency',
    },
    replay: {
      sectionTitle: 'Movement Replay & Visual Trajectory Analysis',
      sectionSubtitle:
        'Inspect how each piece traveled across the workbench using recorded timestamped coordinates and rotation samples.',
      filterAllPieces: 'All Pieces',
      filterPieceLabel: 'Filter by Piece',
      attemptListTitle: 'Recorded Attempt History',
      attemptPrefix: 'Attempt',
      noAttemptsInFilter: 'No recorded attempts match this piece filter in the selected session.',
      sourceCamera: 'Camera Hand',
      sourceMouse: 'Mouse',
      sourceUnknown: 'Unspecified',
      resultSuccess: 'Placed',
      resultMiss: 'Missed',
      playBtn: 'Play',
      pauseBtn: 'Pause',
      restartBtn: 'Restart',
      scrubberLabel: 'Movement replay timeline scrubber',
      speedLabel: 'Playback Speed',
      elapsedLabel: 'Elapsed Time',
      legendPickup: 'Pickup',
      legendTarget: 'Target',
      legendRelease: 'Release',
      legendTraveled: 'Traveled Path',
      legendRemaining: 'Full Path',
      briefSampleNotice:
        'Note: Brief drag with limited samples — recorded path points are displayed, while statistical motion scores remain unavailable.',
      unavailableTitle: 'Movement Replay Unavailable for This Attempt',
      reasonMissingRecording:
        'This attempt is from an earlier record format that does not include a saved trajectory.',
      reasonEmptyTrajectory:
        'No trajectory samples were recorded for this attempt.',
      reasonInsufficientSamples:
        'Only one trajectory point was captured; at least two recorded points are needed to animate movement.',
      reasonInvalidCoordinates:
        'Recorded trajectory coordinates for this attempt could not be validated cleanly.',
      reasonZeroDuration:
        'Recorded drag elapsed time is 0 ms, so temporal playback cannot advance.',
      rotationTitle: 'Rotation Alignment',
      rotationInitial: 'Initial',
      rotationFinal: 'Final',
      rotationTarget: 'Target',
      rotationError: 'Angular Error',
      rotationAdjustments: 'Rotation Events',
      rotationUnavailable:
        'Detailed rotation metadata is unavailable for this recorded attempt.',
      metricsTitle: 'Selected Attempt Metrics',
      metricPathLength: 'Actual Path Length',
      metricDirectDistance: 'Direct Distance',
      comparisonTitle: 'First vs. Last Attempt Comparison',
      comparisonSubtitle:
        'Direct visual and numeric comparison between the first and last valid recorded attempts for this piece.',
      comparisonModeOverlay: 'Overlay',
      comparisonModeSideBySide: 'Side by Side',
      comparisonFirstLabel: 'First Attempt',
      comparisonLastLabel: 'Last Attempt',
      comparisonSelectPrompt:
        'Select a specific piece above to compare its first vs. last recorded attempt.',
      comparisonNoAttempts:
        'No attempts exist for this piece in the selected session.',
      comparisonSingleAttempt:
        'At least 2 valid attempts for this piece are required for comparison; only 1 attempt exists.',
      comparisonInsufficientValid:
        'Fewer than 2 attempts for this piece have valid recorded trajectories for comparison.',
      comparisonMetricLabel: 'Metric',
      comparisonDeltaLabel: 'Delta',
      comparisonDurationLabel: 'Duration',
      comparisonResultLabel: 'Outcome',
    },
    howTo: {
      title: 'Restoration & Full-Hand Guide',
      step1Title: '1. Close Fist to Grab',
      step1Desc:
        'Hover over a golden fragment and close all five fingers into a natural fist to grab it.',
      step2Title: '2. Keep Fist Closed to Carry',
      step2Desc:
        'Keep your fist closed while moving your hand toward the matching slot on the central mask.',
      step3Title: '3. Align & Rotate',
      step3Desc:
        'Gently roll your wrist (or press Q / E) when a piece needs angular alignment.',
      step4Title: '4. Open Five-Finger Palm to Place',
      step4Desc:
        'Open all five fingers clearly into an extended palm when the target zone glows turquoise and gold.',
      mouseTitle: 'Mouse Fallback Controls',
      mouseDesc:
        'Click and drag fragments into position; use mouse wheel or Q / E keys to rotate.',
      closeBtn: 'Got It',
    },
    settings: {
      title: 'Experience Settings',
      languageLabel: 'Interface & Narration Language',
      voiceLabel: 'Voice Narration (Web Speech API)',
      sfxLabel: 'Restoration Sound Effects',
      musicLabel: 'Ambient Temple Soundscape',
      wristRotateLabel: 'Wrist Rotation Control',
      wristRotateDesc: 'Rotate held fragments using gentle wrist roll in camera mode',
      controlModeLabel: 'Default Control Mode',
      resetDataBtn: 'Clear All Saved Sessions',
      resetDone: 'Local session history cleared',
      closeBtn: 'Save & Close',
    },
    speech: {
      gameStart:
        'Welcome, Guardian of Heritage. Your mission is to restore the mask to its glory.',
      placeSuccess:
        'Well done! You have restored a piece of this historical treasure.',
      placeError: 'That is alright, try again.',
      difficultyUp:
        'We noticed improvement in your performance, we will raise the challenge slightly.',
      difficultyDown:
        'Increasing visual guidance and tolerance to support your restoration.',
      victory: 'Magnificent! The mask has returned to its glory once again!',
    },
    training: {
      title: 'Personalized Smart Training',
      subtitle:
        'Focused movement drills grounded in your recorded restoration telemetry, isolated from normal campaign progress.',
      backMenuBtn: 'Back to Main Menu',
      openDashboardBtn: 'Training Progress Log',
      playNormalBtn: 'Start Normal Restoration',
      inputModeLabel: 'Training Input Mode',
      cameraBtn: 'Webcam Hand Tracking',
      mouseBtn: 'Mouse Control',
      statusNoDataLabel: 'No recorded data yet',
      statusInsufficientLabel: 'Insufficient data for diagnosis',
      statusReadyLabel: 'Evidence-based diagnosis active',
      recommendedTitle: 'Recommended for You',
      recommendedSubtitle:
        'Prioritized drills derived directly from weaknesses observed in your recorded gameplay.',
      noRecommendationsDesc:
        'No weaknesses are diagnosed until sufficient real gameplay attempts are recorded. Complete normal restoration attempts first to unlock personalized recommendations.',
      allDrillsTitle: 'Skill Drills & Interactive Practice',
      allDrillsSubtitle:
        'Select any movement skill and difficulty tier to run a live interactive exercise with real metrics.',
      freePracticeNotice:
        'Note: Drills below are available as unguided practice and are not personalized diagnoses without sufficient gameplay telemetry.',
      evidenceLabel: 'Measured Baseline',
      samplesProgressLabel: 'Valid Samples',
      insufficientSkillData: 'Insufficient data',
      noSkillData: 'No data',
      difficultyLabel: 'Drill Tier',
      repsLabel: 'Target Reps',
      durationLabel: 'Est. Duration',
      startDrillBtn: 'Start Drill',
      arenaPauseBtn: 'Pause',
      arenaResumeBtn: 'Resume',
      arenaRestartBtn: 'Restart Drill',
      arenaFinishEarlyBtn: 'End Early',
      arenaBackHubBtn: 'Back to Training Hub',
      arenaPausedTitle: 'Training Drill Paused',
      arenaPausedDesc: 'Resume your current drill, restart fresh, or return safely to the training hub.',
      arenaProgressLabel: 'Rep',
      arenaModeCamera: 'Hand Tracking',
      arenaModeMouse: 'Mouse',
      arenaHandReady: 'Hand detected',
      arenaHandMissing: 'Hand not detected',
      arenaPinchActive: 'Object held (fist closed)',
      arenaBriefMoveToast: 'Movement was too brief — drag steadily toward the target zone.',
      arenaStayInsideToast: 'Guide closer to the target zone before releasing.',
      arenaHoldSteadyPrompt: 'Hold steady inside the stabilization ring until the meter fills...',
      arenaDropResetToast: 'Hold released early — start again from the capture ring.',
      summaryCompletedLabel: 'Exercise Completed',
      summaryExitedEarlyLabel: 'Ended Early',
      summaryPrimaryScoreLabel: 'Measured Skill Score',
      summaryRepsLabel: 'Reps Completed',
      summaryAvgTimeLabel: 'Avg. Rep Time',
      summaryComparisonTitle: 'Comparison vs. Previous Valid Run',
      summaryNoPriorRun:
        'First valid baseline recorded for this skill — complete another run later to measure change.',
      summaryImprovedBy: 'Higher by',
      summaryLowerBy: 'Lower by',
      summarySameScore: 'Matched previous recorded score',
      summaryNextRecommendedBtn: 'Next Recommended Drill',
      summaryRetryBtn: 'Repeat Drill',
      summaryBackHubBtn: 'Back to Training Hub',
      dashboardSectionTitle: 'Smart Training Progress & Exercise Log',
      dashboardSectionSubtitle:
        'Dedicated history of completed skill drills and training trends over time, tracked separately from campaign sessions.',
      dashboardStateNoData: 'No training exercises recorded yet',
      dashboardStateInsufficient: 'Partial data — some runs ended early or had brief movement samples',
      dashboardStateReady: 'Valid training measurements available',
      dashboardCompletedCount: 'Completed Drills',
      dashboardTotalRunsCount: 'Total Training Runs',
      dashboardStrengthsLabel: 'Observed Strengths (Gameplay)',
      dashboardWeaknessesLabel: 'Detected Focus Areas',
      dashboardNoneDetected: 'None confirmed yet',
      dashboardChartTitle: 'Training Skill Score Over Time',
      dashboardChartInsufficient:
        'Complete at least one training drill with valid motion samples to plot training progression.',
      dashboardHistoryTitle: 'Recorded Training Runs',
      dashboardHistoryEmpty: 'No Smart Training runs have been saved yet.',
      dashboardClearHistoryBtn: 'Clear Training History Only',
      dashboardGoTrainingBtn: 'Open Smart Training',
      dashboardNextStepsTitle: 'Recommended Next Steps',
      dashboardDisclaimer:
        'Note: Training metrics summarize actual recorded interactions and do not constitute clinical assessment.',
      sfxLabel: 'SFX',
      muteSfxLabel: 'Mute sound effects',
      unmuteSfxLabel: 'Unmute sound effects',
      muteVoiceLabel: 'Mute voice narration',
      unmuteVoiceLabel: 'Unmute voice narration',
    },
  },
};
