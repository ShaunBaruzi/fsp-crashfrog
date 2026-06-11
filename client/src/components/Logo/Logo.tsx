import logo from "@/assets/logo.svg";
import "./Logo.scss";

function Logo() {
  return (
    <div className="logo">
      <img className="logo__img" src={logo} />
      <div className="logo__label">CrashFrog</div>
    </div>
  );
}

export default Logo;
