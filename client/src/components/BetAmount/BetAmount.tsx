import React from "react";
import "./BetAmount.scss";

const BetAmount: React.FC<{
  amountValue: number | null | string;
  onAmountChange: (value: number) => void;
  disabled?: boolean;
}> = ({ amountValue: betAmountValue, onAmountChange, disabled = false }) => {
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    const sanitizedValue = value.replace(/[^0-9]/g, '');
    onAmountChange(Number(sanitizedValue));
  };

  return (
    <div className="betAmount">
      <div>
        <p className="betAmount__label">Bet</p>
        <input
          className="betAmount__input"
          type="text"
          inputMode="numeric"
          min={1}
          value={betAmountValue == null ? '' : betAmountValue}
          onChange={handleInputChange}
          disabled={disabled}
        />
      </div>
    </div>
  );
};

export default BetAmount;
