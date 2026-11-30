import React from 'react';
import { createPortal } from 'react-dom';
import { useGameStore } from '../../stores/useGameStore';
import { CHECKIN_COINS, CHECKIN_XP } from '../../config/economy';

// ============================================================================
// (A) D6c: InWorkoutUnwellStopSheet
// ============================================================================
export interface InWorkoutUnwellStopSheetProps {
  isOpen: boolean;
  summary?: string;
  onConfirm: () => void;
  onResume: () => void;
}

export const InWorkoutUnwellStopSheet: React.FC<InWorkoutUnwellStopSheetProps> = ({
  isOpen,
  summary,
  onConfirm,
  onResume,
}) => {
  if (!isOpen) return null;
  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#29221E]/45 backdrop-blur-[2px]"
      onClick={(e) => {
        // Backdrop click must NOT confirm. Dismissing via backdrop behaves as resume.
        if (e.target === e.currentTarget) {
          onResume();
        }
      }}
    >
      <div
        style={{
          backgroundColor: '#FFFDF8',
          borderColor: '#E5DCCB',
        }}
        className="w-full max-w-[430px] rounded-t-[22px] border-t-[1.5px] p-4 pb-8 max-h-[88vh] overflow-y-auto shadow-2xl text-[#29221E]"
        data-testid="in-workout-unwell-stop-sheet"
      >
        {/* Grab bar */}
        <div className="w-10 h-1.5 rounded-full bg-[#E5DCCB] mx-auto mb-3" />

        {/* Title */}
        <h2 className="text-lg font-black text-[#29221E] text-center mb-3">
          先停止運動
        </h2>

        {/* Calm medical advice body */}
        <div
          style={{
            backgroundColor: '#FAF6F0',
            borderColor: '#E5DCCB',
          }}
          className="rounded-2xl border-[1.5px] p-3.5 text-sm font-bold text-[#29221E] leading-relaxed"
        >
          先停止運動；頭暈、胸悶或疼痛持續的話，請就醫。
        </div>

        {/* Emphasized 119 emergency block */}
        <div
          style={{
            backgroundColor: '#FFF1F2',
            borderColor: '#FECDD3',
          }}
          className="mt-2.5 rounded-2xl border-[1.5px] p-3.5 text-center"
        >
          <div className="text-sm font-extrabold text-[#9F1239] leading-snug">
            如果胸痛、呼吸困難或快昏倒，請立即撥打
          </div>
          <div className="text-4xl font-black text-[#BE123C] tracking-wider mt-1">
            119
          </div>
        </div>

        {/* Saved note and live session summary */}
        <div
          style={{
            backgroundColor: '#FAF6F0',
            borderColor: '#E5DCCB',
          }}
          className="mt-3 rounded-2xl border-[1.5px] p-3 text-left"
        >
          <b className="text-[13px] font-black text-[#29221E] block">
            已做的部分會幫你存好
          </b>
          {summary ? (
            <span className="text-xs font-bold text-[#786B63] block mt-0.5">
              {summary}
            </span>
          ) : null}
        </div>

        {/* Primary button: 結束並存下紀錄 */}
        <button
          type="button"
          data-testid="unwell-stop-confirm"
          onClick={onConfirm}
          style={{
            background: 'linear-gradient(#FB923C, #EA580C)',
            boxShadow: '0 4px 0 #B8460A',
          }}
          className="mt-3.5 w-full py-3.5 rounded-2xl text-white font-black text-base active:translate-y-0.5 transition cursor-pointer"
        >
          結束並存下紀錄
        </button>

        {/* Secondary outline button: 按錯了，回到訓練 */}
        <button
          type="button"
          data-testid="unwell-stop-resume"
          onClick={onResume}
          style={{
            backgroundColor: '#FFFDF8',
            borderColor: '#E5DCCB',
            boxShadow: '0 3px 0 #E5DCCB',
          }}
          className="mt-2 w-full min-h-[40px] py-2.5 rounded-2xl border-[1.5px] text-[#5C4A3E] font-bold text-sm active:translate-y-0.5 transition cursor-pointer flex items-center justify-center"
        >
          按錯了，回到訓練
        </button>
      </div>
    </div>,
    document.body
  );
};

// ============================================================================
// (B) D6d / D6e: InWorkoutUnwellResultSheet
// ============================================================================
export const InWorkoutUnwellResultSheet: React.FC = () => {
  const store = useGameStore();
  const unwellStopResult = store.unwellStopResult;

  // full_checkin uses existing CheckInResultModal; empty or saved_below uses D6d; half_counted uses D6e
  if (!unwellStopResult || unwellStopResult.outcome === 'full_checkin') {
    return null;
  }
  if (typeof document === 'undefined') return null;

  const handleHome = () => {
    store.clearUnwellStopResult();
    store.setActiveTab('home');
    store.setWorkoutSubView('picker');
  };

  const isHalfCounted = unwellStopResult.outcome === 'half_counted';
  const xp = unwellStopResult.granted?.xp ?? CHECKIN_XP;
  const coins = unwellStopResult.granted?.coins ?? CHECKIN_COINS;
  const hasSavedRecord = unwellStopResult.outcome !== 'empty' && !!unwellStopResult.summary;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#29221E]/45 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleHome();
        }
      }}
    >
      <div
        style={{
          backgroundColor: '#FFFDF8',
          borderColor: '#E5DCCB',
        }}
        className="w-full max-w-[430px] rounded-t-[22px] border-t-[1.5px] p-4 pb-8 max-h-[88vh] overflow-y-auto shadow-2xl text-[#29221E]"
        data-testid={isHalfCounted ? 'unwell-half-counted-sheet' : 'unwell-saved-result-sheet'}
      >
        {/* Grab bar */}
        <div className="w-10 h-1.5 rounded-full bg-[#E5DCCB] mx-auto mb-3" />

        {isHalfCounted ? (
          // ================= D6e: 達一半・今天也算數了 =================
          <>
            <h2 className="text-xl font-black text-[#29221E] text-center leading-snug">
              身體優先，今天也算數了
            </h2>
            <p className="text-xs font-bold text-[#786B63] text-center mt-1">
              不舒服時做到一半，也幫你算今天
            </p>

            {/* Grant Chips: +100 XP, +70 幣, 可以出擊了 */}
            <div className="flex items-center justify-center gap-2 mt-3">
              <span className="text-xs font-black px-2.5 py-1 rounded-full bg-[#FFF1E4] text-[#C2410C] border border-[#FED7AA]">
                +{xp} XP
              </span>
              <span className="text-xs font-black px-2.5 py-1 rounded-full bg-[#FFF7E0] text-[#8A5A00] border border-[#F5D58A]">
                +{coins} 幣
              </span>
              <span className="text-xs font-black px-2.5 py-1 rounded-full bg-[#E8F5EE] text-[#0F7A55] border border-[#B9E3CF]">
                可以出擊了
              </span>
            </div>

            {/* Session Summary */}
            {unwellStopResult.summary ? (
              <div
                style={{
                  backgroundColor: '#FAF6F0',
                  borderColor: '#E5DCCB',
                }}
                className="mt-3 rounded-2xl border-[1.5px] p-3 text-left"
              >
                <b className="text-sm font-black text-[#29221E] block">
                  {unwellStopResult.summary}
                </b>
                <div className="text-xs font-bold text-[#786B63] mt-0.5">
                  已存進今天的紀錄
                </div>
              </div>
            ) : null}

            {/* Medical Advice */}
            <div
              style={{
                backgroundColor: '#FAF6F0',
                borderColor: '#E5DCCB',
              }}
              className="mt-3 rounded-2xl border-[1.5px] p-3.5 text-sm font-bold text-[#29221E] leading-relaxed text-left"
            >
              先停止運動；頭暈、胸悶或疼痛持續的話，請就醫。
            </div>

            {/* 119 Block */}
            <div
              style={{
                backgroundColor: '#FFF1F2',
                borderColor: '#FECDD3',
              }}
              className="mt-2.5 rounded-2xl border-[1.5px] p-3.5 text-center"
            >
              <div className="text-sm font-extrabold text-[#9F1239] leading-snug">
                如果胸痛、呼吸困難或快昏倒，請立即撥打
              </div>
              <div className="text-4xl font-black text-[#BE123C] tracking-wider mt-1">
                119
              </div>
            </div>

            {/* Primary button: 回首頁休息 */}
            <button
              type="button"
              data-testid="unwell-result-home"
              onClick={handleHome}
              style={{
                background: 'linear-gradient(#FB923C, #EA580C)',
                boxShadow: '0 4px 0 #B8460A',
              }}
              className="mt-4 w-full py-3.5 rounded-2xl text-white font-black text-base active:translate-y-0.5 transition cursor-pointer"
            >
              回首頁休息
            </button>

            {/* Footer */}
            <div className="text-xs font-bold text-[#786B63] text-center mt-2.5">
              出擊不用動，想打 Boss 也可以從冒險進去
            </div>
          </>
        ) : (
          // ================= D6d: 未達一半／本週第3次／空動作 =================
          <>
            <h2 className="text-xl font-black text-[#29221E] text-center leading-snug">
              身體優先，今天的紀錄已經幫你存好了
            </h2>

            {/* Session Summary if a record was saved (omit for empty) */}
            {hasSavedRecord ? (
              <div
                style={{
                  backgroundColor: '#FAF6F0',
                  borderColor: '#E5DCCB',
                }}
                className="mt-3 rounded-2xl border-[1.5px] p-3 text-left flex items-center justify-between"
              >
                <div>
                  <b className="text-sm font-black text-[#29221E] block">
                    {unwellStopResult.summary}
                  </b>
                  <div className="text-xs font-bold text-[#786B63] mt-0.5">
                    已存進今天的紀錄
                  </div>
                </div>
                <span className="text-[10.5px] font-extrabold px-2 py-0.5 rounded-full bg-[#F4EFE6] text-[#786B63] border border-[#E5DCCB]">
                  已存
                </span>
              </div>
            ) : null}

            {/* Assurance line */}
            <div className="text-xs font-bold text-[#786B63] text-center mt-3 leading-relaxed">
              沒有扣任何東西。今天不會再跳提醒，隊友也不會催你。
            </div>

            {/* Medical Advice */}
            <div
              style={{
                backgroundColor: '#FAF6F0',
                borderColor: '#E5DCCB',
              }}
              className="mt-3 rounded-2xl border-[1.5px] p-3.5 text-sm font-bold text-[#29221E] leading-relaxed text-left"
            >
              先停止運動；頭暈、胸悶或疼痛持續的話，請就醫。
            </div>

            {/* 119 Block */}
            <div
              style={{
                backgroundColor: '#FFF1F2',
                borderColor: '#FECDD3',
              }}
              className="mt-2.5 rounded-2xl border-[1.5px] p-3.5 text-center"
            >
              <div className="text-sm font-extrabold text-[#9F1239] leading-snug">
                如果胸痛、呼吸困難或快昏倒，請立即撥打
              </div>
              <div className="text-4xl font-black text-[#BE123C] tracking-wider mt-1">
                119
              </div>
            </div>

            {/* Primary button: 回首頁 */}
            <button
              type="button"
              data-testid="unwell-result-home"
              onClick={handleHome}
              style={{
                background: 'linear-gradient(#FB923C, #EA580C)',
                boxShadow: '0 4px 0 #B8460A',
              }}
              className="mt-4 w-full py-3.5 rounded-2xl text-white font-black text-base active:translate-y-0.5 transition cursor-pointer"
            >
              回首頁
            </button>
          </>
        )}
      </div>
    </div>,
    document.body
  );
};

export const InWorkoutUnwellSheets: React.FC = () => {
  return <InWorkoutUnwellResultSheet />;
};
