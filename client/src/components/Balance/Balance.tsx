import "./Balance.scss";

const Balance = ({ balance: balance }: { balance: number }) => {
  return (
    <div className="balance">
      <p className="balance__label">Balance</p>
      <p className="balance__value">{balance}</p>
    </div>
  );
};

export default Balance;
