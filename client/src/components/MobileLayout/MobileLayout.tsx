import HiLoButton from "../HiLoButton/HiLoButton";
import "./MobileLayout.scss";

const MobileLayout: React.FC<{
  onBet: (isHigher: boolean) => void;
  outComeValue: number | null | undefined;
  isRoundOver: boolean;
}> = ({ onBet, outComeValue, isRoundOver }) => {
  const isHigherDisabled = outComeValue === 10;
  const isLowerDisabled = outComeValue === 1;
  return (
    <>
      <p className="outcomeValue">{outComeValue}</p>
      <div className="buttonsContainer">
        <HiLoButton
          type="low"
          onClick={() => onBet(false)}
          disabled={isLowerDisabled || !isRoundOver}
        />
        <HiLoButton
          type="high"
          onClick={() => onBet(true)}
          disabled={isHigherDisabled || !isRoundOver}
        />
      </div>
    </>
  );
};

export default MobileLayout;
