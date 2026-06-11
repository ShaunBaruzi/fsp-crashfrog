import HiLoButton from "../HiLoButton/HiLoButton";

const DesktopLayout: React.FC<{
  onBet: (isHigher: boolean) => void;
  outComeValue: number | null | undefined;
  isRoundOver: boolean;
}> = ({ onBet, outComeValue, isRoundOver }) => {
  const isHigherDisabled = outComeValue === 10;
  const isLowerDisabled = outComeValue === 1;
  return (
    <>
      <HiLoButton
        type="low"
        onClick={() => onBet(false)}
        disabled={isLowerDisabled || !isRoundOver}
      />
      <p className="outcomeValue">{outComeValue}</p>
      <HiLoButton
        type="high"
        onClick={() => onBet(true)}
        disabled={isHigherDisabled || !isRoundOver}
      />
    </>
  );
};

export default DesktopLayout;
