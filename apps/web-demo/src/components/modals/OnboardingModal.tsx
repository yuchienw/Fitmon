import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useGameStore } from '../../stores/useGameStore';
import {
  ONBOARDING_T6_A_TITLE,
  ONBOARDING_T6_A_BODY,
  ONBOARDING_T6_B_TITLE,
  ONBOARDING_T6_B_BODY,
  ONBOARDING_T6_B_NOTE,
  ONBOARDING_T6_C_TITLE,
  ONBOARDING_T6_C_BODY,
  ONBOARDING_T6_D_TITLE,
  ONBOARDING_T6_D_BODY,
  ONBOARDING_T6_D_NOTE,
  ONBOARDING_BTN_SKIP,
  ONBOARDING_BTN_NEXT,
  ONBOARDING_BTN_START,
  shouldShowOnboardingFlow,
} from '../../game/onboarding';
import { publicAsset } from '../../game/sportAssets';

export type OnboardingStepKey = 'a' | 'b' | 'c' | 'd';

export const OnboardingModal: React.FC = () => {
  const store = useGameStore();
  const [stepIndex, setStepIndex] = useState<number>(0); // 0=a, 1=b, 2=c, 3=d

  const isVisible = shouldShowOnboardingFlow({
    disclaimerAcceptedAt: store.disclaimerAcceptedAt,
    onboardingCompletedAt: store.onboardingCompletedAt,
  });

  if (!isVisible) {
    return null;
  }

  const stepKeys: OnboardingStepKey[] = ['a', 'b', 'c', 'd'];
  const currentKey = stepKeys[stepIndex] ?? 'a';

  const handleSkip = () => {
    const resumeSettings = store.onboardingResumeToSettings;
    store.completeOnboarding();
    if (resumeSettings) {
      store.setSettingsOpen(true);
    }
  };

  const handleNext = () => {
    if (stepIndex < 3) {
      setStepIndex((prev) => prev + 1);
    } else {
      handleComplete();
    }
  };

  const handleBack = () => {
    if (stepIndex > 0) {
      setStepIndex((prev) => prev - 1);
    }
  };

  const handleComplete = () => {
    const resumeSettings = store.onboardingResumeToSettings;
    store.completeOnboarding();
    if (resumeSettings) {
      store.setSettingsOpen(true);
    }
  };

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex justify-center items-center bg-[#ebe4d8] select-none"
      data-testid="onboarding-flow"
    >
      <div
        className="w-full max-w-[430px] h-[100dvh] flex flex-col bg-[#FAF6F0] text-[#29221E] overflow-hidden relative shadow-2xl font-sans"
        data-testid="onboarding-step"
        data-step={stepIndex + 1}
      >
        {/* Top Header with Real Store Values */}
        <div
          className="h-[52px] flex items-center px-3 gap-1.5 border-b border-[#E5DCCB] bg-[#FFFDF8] flex-shrink-0"
        >
          <div
            style={{ background: 'linear-gradient(#FB923C, #EA580C)' }}
            className="w-[30px] h-[30px] rounded-[9px] text-white font-black text-[13px] flex items-center justify-center flex-shrink-0 shadow-sm"
          >
            FM
          </div>
          <div className="font-black text-[15px] text-[#29221E]">FitMon</div>
          <span className="text-[11px] font-extrabold bg-[#E8F5EE] text-[#0F7A55] border border-[#B9E3CF] rounded-full px-[7px] py-[1px] flex-shrink-0">
            Lv.{store.level}
          </span>
          <div className="flex-1" />
          <span className="text-[12px] font-extrabold border border-[#E5DCCB] bg-white rounded-[10px] px-2 py-1 flex items-center gap-1 flex-shrink-0 text-[#29221E] shadow-sm">
            <i
              style={{
                background: 'radial-gradient(circle at 40% 35%, #FDE68A, #F59E0B 70%)',
              }}
              className="w-3.5 h-3.5 rounded-full border-[1.5px] border-[#B45309] inline-block"
            />
            {store.coins}
          </span>
        </div>

        {/* Content Container */}
        <div
          className="flex-1 min-h-0 flex flex-col px-4 sm:px-5 py-3 sm:py-4 justify-between"
          data-testid={`step-${currentKey}`}
        >
          {/* Ob Top: Back, StepDots, Skip */}
          <div className="flex items-center justify-between min-h-[44px] mb-2 flex-shrink-0">
            {stepIndex > 0 ? (
              <button
                type="button"
                onClick={handleBack}
                data-testid="onboarding-back"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[14px] font-extrabold text-[#5C4A3E] px-1.5 active:opacity-70 transition cursor-pointer"
              >
                ‹ 上一步
              </button>
            ) : (
              <div
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[14px] font-extrabold text-transparent px-1.5 pointer-events-none select-none"
                aria-hidden="true"
              >
                ‹ 上一步
              </div>
            )}

            {/* StepDots (4 dots: seen=#86D3AF, current=orange gradient, upcoming=#E5DCCB) */}
            <div className="flex items-center gap-2">
              {[0, 1, 2, 3].map((idx) => {
                if (idx === stepIndex) {
                  return (
                    <i
                      key={idx}
                      style={{ background: 'linear-gradient(#FB923C, #EA580C)' }}
                      className="w-2.5 h-2.5 rounded-full inline-block transition-all"
                    />
                  );
                }
                if (idx < stepIndex) {
                  return (
                    <i
                      key={idx}
                      className="w-2 h-2 rounded-full bg-[#86D3AF] inline-block transition-all"
                    />
                  );
                }
                return (
                  <i
                    key={idx}
                    className="w-2 h-2 rounded-full bg-[#E5DCCB] inline-block transition-all"
                  />
                );
              })}
            </div>

            {/* Skip (No confirmation dialog) */}
            <button
              type="button"
              onClick={handleSkip}
              data-testid="onboarding-skip"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[14px] font-extrabold text-[#5C4A3E] px-1.5 active:opacity-70 transition cursor-pointer"
            >
              {ONBOARDING_BTN_SKIP}
            </button>
          </div>

          {/* Middle Body */}
          <div className="flex-1 min-h-0 flex flex-col justify-center gap-2.5 sm:gap-3 overflow-y-auto py-1">
            {/* Stage illustration */}
            {currentKey === 'a' && (
              <div
                style={{
                  background: 'linear-gradient(#FFF8EC, #F5E6C8)',
                }}
                className="relative rounded-[18px] border-[1.5px] border-[#E5DCCB] flex items-end justify-center overflow-hidden h-[170px] sm:h-[220px] max-h-[28vh] flex-shrink-0"
              >
                <img
                  src={publicAsset('t6/hero-cheer.png')}
                  alt="FitMon Hero Cheer"
                  className="h-[155px] sm:h-[200px] max-h-[92%] object-contain block"
                />
              </div>
            )}

            {currentKey === 'b' && (
              <div
                style={{
                  background: 'linear-gradient(#FFF8EC, #F5E6C8)',
                }}
                className="relative rounded-[18px] border-[1.5px] border-[#E5DCCB] flex items-end justify-center overflow-hidden h-[155px] sm:h-[195px] max-h-[26vh] flex-shrink-0"
              >
                <img
                  src={publicAsset('t6/hero-idle.png')}
                  alt="FitMon Hero Idle"
                  className="h-[140px] sm:h-[180px] max-h-[92%] object-contain block"
                />
              </div>
            )}

            {currentKey === 'c' && (
              <div
                style={{
                  background: 'linear-gradient(#FFF8EC, #F5E6C8)',
                }}
                className="relative rounded-[18px] border-[1.5px] border-[#E5DCCB] flex items-end justify-center overflow-hidden h-[125px] sm:h-[160px] max-h-[22vh] flex-shrink-0"
              >
                <img
                  src={publicAsset('t6/hero-cheer.png')}
                  alt="FitMon Hero Cheer"
                  className="h-[115px] sm:h-[148px] max-h-[92%] object-contain block"
                />
              </div>
            )}

            {currentKey === 'd' && (
              <div
                style={{
                  background: 'linear-gradient(#FFF8EC, #F5E6C8)',
                }}
                className="relative rounded-[18px] border-[1.5px] border-[#E5DCCB] flex items-end justify-center overflow-hidden h-[175px] sm:h-[225px] max-h-[28vh] flex-shrink-0"
              >
                <img
                  src={publicAsset('assets/adventure/boss_sofa_potato.svg')}
                  alt="Sofa Potato Boss"
                  className="absolute left-[10%] sm:left-[12%] bottom-2 w-[100px] sm:w-[120px] object-contain"
                />
                <div className="relative z-10 ml-10 sm:ml-12">
                  <img
                    src={publicAsset('t6/hero-charged.png')}
                    alt="FitMon Hero Charged"
                    className="h-[155px] sm:h-[195px] max-h-[92%] object-contain block"
                  />
                </div>
              </div>
            )}

            {/* LoopStrip: 運動 / 先記下 → 打卡 / 自動 → 出擊 / 打 Boss */}
            <div className="flex items-stretch gap-1.5 w-full max-w-[340px] mx-auto flex-shrink-0">
              {/* Item 1: 運動 / 先記下 */}
              <div
                className={`flex-1 rounded-[14px] p-2 sm:p-2.5 pt-2 text-center transition-all flex flex-col items-center justify-center border-[1.5px] ${
                  currentKey === 'b'
                    ? 'border-[#FB923C] bg-[#FFF7EE] shadow-[0_3px_0_#F3C29A]'
                    : 'border-[#E5DCCB] bg-[#FFFDF8] shadow-[0_3px_0_#E5DCCB]'
                }`}
              >
                <img
                  src={publicAsset('t4-d4/icon-walk.png')}
                  alt=""
                  className="h-7 w-7 object-contain block mx-auto mb-1"
                />
                <b
                  className={`block text-[13px] font-black leading-tight ${
                    currentKey === 'b' ? 'text-[#C2410C]' : 'text-[#29221E]'
                  }`}
                >
                  運動
                </b>
                <span
                  className={`block text-[10px] font-extrabold mt-0.5 ${
                    currentKey === 'b' ? 'text-[#C2410C]' : 'text-[#786B63]'
                  }`}
                >
                  先記下
                </span>
              </div>

              {/* Arrow */}
              <div className="flex items-center justify-center text-[#C9B8A2] font-black text-[16px] flex-shrink-0 pb-2.5">
                →
              </div>

              {/* Item 2: 打卡 / 自動 */}
              <div
                className={`flex-1 rounded-[14px] p-2 sm:p-2.5 pt-2 text-center transition-all flex flex-col items-center justify-center border-[1.5px] ${
                  currentKey === 'c'
                    ? 'border-[#10B981] bg-[#F0FAF5] shadow-[0_3px_0_#B9E3CF]'
                    : 'border-[#E5DCCB] bg-[#FFFDF8] shadow-[0_3px_0_#E5DCCB]'
                }`}
              >
                <div
                  style={{
                    background: '#E8F5EE',
                    color: '#059669',
                  }}
                  className="h-7 w-7 rounded-[9px] flex items-center justify-center text-[16px] font-black mx-auto mb-1"
                >
                  ✓
                </div>
                <b
                  className={`block text-[13px] font-black leading-tight ${
                    currentKey === 'c' ? 'text-[#065F46]' : 'text-[#29221E]'
                  }`}
                >
                  打卡
                </b>
                <span
                  className={`block text-[10px] font-extrabold mt-0.5 ${
                    currentKey === 'c' ? 'text-[#065F46]' : 'text-[#786B63]'
                  }`}
                >
                  自動
                </span>
              </div>

              {/* Arrow */}
              <div className="flex items-center justify-center text-[#C9B8A2] font-black text-[16px] flex-shrink-0 pb-2.5">
                →
              </div>

              {/* Item 3: 出擊 / 打 Boss */}
              <div
                className={`flex-1 rounded-[14px] p-2 sm:p-2.5 pt-2 text-center transition-all flex flex-col items-center justify-center border-[1.5px] ${
                  currentKey === 'd'
                    ? 'border-[#FB923C] bg-[#FFF7EE] shadow-[0_3px_0_#F3C29A]'
                    : 'border-[#E5DCCB] bg-[#FFFDF8] shadow-[0_3px_0_#E5DCCB]'
                }`}
              >
                <img
                  src={publicAsset('assets/adventure/boss_sofa_potato.svg')}
                  alt=""
                  className="h-7 w-7 object-contain block mx-auto mb-1"
                />
                <b
                  className={`block text-[13px] font-black leading-tight ${
                    currentKey === 'd' ? 'text-[#C2410C]' : 'text-[#29221E]'
                  }`}
                >
                  出擊
                </b>
                <span
                  className={`block text-[10px] font-extrabold mt-0.5 ${
                    currentKey === 'd' ? 'text-[#C2410C]' : 'text-[#786B63]'
                  }`}
                >
                  打 Boss
                </span>
              </div>
            </div>

            {/* Step C Rewards row (+100 經驗值・一天一次、+70 遊戲幣・一天一次) */}
            {currentKey === 'c' && (
              <div className="flex gap-2 justify-center w-full max-w-[340px] mx-auto flex-shrink-0">
                <div className="flex-1 max-w-[150px] bg-[#FFFDF8] border-[1.5px] border-[#E5DCCB] rounded-[14px] p-2 pt-2 text-center shadow-[0_3px_0_#D8CCB8]">
                  <div className="w-7 h-7 rounded-[9px] bg-[#FFF1E4] mx-auto flex items-center justify-center text-[14px] mb-0.5">
                    ✨
                  </div>
                  <div
                    style={{ fontFamily: '"Press Start 2P", monospace' }}
                    className="text-[15px] text-[#C2410C] my-1 leading-tight font-normal"
                  >
                    +100
                  </div>
                  <div className="text-[11.5px] font-extrabold text-[#786B63]">
                    經驗值・一天一次
                  </div>
                </div>

                <div className="flex-1 max-w-[150px] bg-[#FFFDF8] border-[1.5px] border-[#E5DCCB] rounded-[14px] p-2 pt-2 text-center shadow-[0_3px_0_#D8CCB8]">
                  <i
                    style={{
                      background: 'radial-gradient(circle at 40% 35%, #FDE68A, #F59E0B 70%)',
                    }}
                    className="w-[18px] h-[18px] rounded-full border-[1.5px] border-[#B45309] block mx-auto my-1"
                  />
                  <div
                    style={{ fontFamily: '"Press Start 2P", monospace' }}
                    className="text-[15px] text-[#0F7A55] my-1 leading-tight font-normal"
                  >
                    +70
                  </div>
                  <div className="text-[11.5px] font-extrabold text-[#786B63]">
                    遊戲幣・一天一次
                  </div>
                </div>
              </div>
            )}

            {/* Title & Body */}
            <div className="text-center space-y-1.5 flex-shrink-0">
              <h2 className="font-black text-[20px] sm:text-[22px] leading-snug tracking-tight text-[#29221E]">
                {currentKey === 'a' && ONBOARDING_T6_A_TITLE}
                {currentKey === 'b' && ONBOARDING_T6_B_TITLE}
                {currentKey === 'c' && ONBOARDING_T6_C_TITLE}
                {currentKey === 'd' && ONBOARDING_T6_D_TITLE}
              </h2>
              <div className="text-[13.5px] sm:text-[14.5px] font-semibold leading-relaxed text-[#5C4A3E]">
                {currentKey === 'a' && ONBOARDING_T6_A_BODY}
                {currentKey === 'b' && ONBOARDING_T6_B_BODY}
                {currentKey === 'c' && ONBOARDING_T6_C_BODY}
                {currentKey === 'd' && ONBOARDING_T6_D_BODY}
              </div>
            </div>

            {/* Note box (only on b and d) */}
            {currentKey === 'b' && (
              <div className="text-[12px] text-[#786B63] bg-[#FAF6F0] border border-dashed border-[#D8CCB8] rounded-[10px] p-2 px-2.5 text-center leading-relaxed flex-shrink-0">
                {ONBOARDING_T6_B_NOTE}
              </div>
            )}

            {currentKey === 'd' && (
              <div className="text-[12px] text-[#786B63] bg-[#FAF6F0] border border-dashed border-[#D8CCB8] rounded-[10px] p-2 px-2.5 text-center leading-relaxed flex-shrink-0">
                {ONBOARDING_T6_D_NOTE}
              </div>
            )}
          </div>

          {/* Bottom CTA Button */}
          <div className="pt-2 sm:pt-3 flex-shrink-0">
            {stepIndex < 3 ? (
              <button
                type="button"
                onClick={handleNext}
                data-testid="onboarding-next"
                style={{
                  background: 'linear-gradient(#FB923C, #EA580C)',
                  boxShadow: '0 4px 0 #B8460A',
                }}
                className="w-full min-h-[48px] rounded-[14px] font-black text-base text-white flex items-center justify-center active:translate-y-0.5 transition cursor-pointer"
              >
                {ONBOARDING_BTN_NEXT}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleComplete}
                data-testid="onboarding-start"
                style={{
                  background: 'linear-gradient(#FB923C, #EA580C)',
                  boxShadow: '0 4px 0 #B8460A',
                }}
                className="w-full min-h-[48px] rounded-[14px] font-black text-base text-white flex items-center justify-center active:translate-y-0.5 transition cursor-pointer"
              >
                {ONBOARDING_BTN_START}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
