import higherImg from "@/assets/higher.png";
import lowerImg from "@/assets/lower.png";
import "./HiLoButton.scss";

export type HiLoType = "high" | "low";

const HiLoButton: React.FC<{
  type: HiLoType;
  onClick: () => void;
  disabled?: boolean;
}> = ({ type, onClick, disabled }) => {
  const isHigher = type === "high";
  return (
    <div>
      <button className="betButton" onClick={onClick} disabled={disabled}>
        {isHigher ? "Higher" : "Lower"}
        <img
          src={isHigher ? higherImg : lowerImg}
          alt={isHigher ? "Higher" : "Lower"}
        />
      </button>
    </div>
  );
};

export default HiLoButton;
