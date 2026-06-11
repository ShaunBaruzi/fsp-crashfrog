import "./Outcome.scss";
export type OutcomeType = "win" | "loss" | "";

interface OutcomeProps {
  status: OutcomeType;
  fadeOut: boolean;
}

const Outcome: React.FC<OutcomeProps> = ({ status, fadeOut }) => {
  const getText = () => {
    if (!status) return "";
    return status === "win" ? "You Won!" : "You Lost!";
  };

  return (
    <span className={`outcome ${status} ${fadeOut ? "fade-out" : ""}`}>
      {getText()}
    </span>
  );
};

export default Outcome;
