import Image from "next/image";
import { RobotDepth } from "./robot-depth";

/** Theme-aware robot artwork used as a continuous landing-page background. */
export function Robot({ className = "" }: { className?: string }) {
  return (
    <div className={`robot ${className}`} aria-hidden="true">
      <Image
        className="robot-art robot-art-dark"
        src="/robot/robot-dark.webp"
        width={3548}
        height={3548}
        alt=""
        sizes="(max-width: 860px) 148vw, 72vw"
        quality={90}
      />
      <Image
        className="robot-art robot-art-light"
        src="/robot/robot-light.webp"
        width={3548}
        height={3548}
        alt=""
        sizes="(max-width: 860px) 148vw, 72vw"
        quality={90}
      />
      <RobotDepth />
      <span className="robot-eye-glow" />
    </div>
  );
}
