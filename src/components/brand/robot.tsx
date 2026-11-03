import Image from "next/image";

/** Theme-aware robot artwork used as a continuous landing-page background. */
export function Robot({ className = "" }: { className?: string }) {
  return (
    <div className={`robot ${className}`} aria-hidden="true">
      <Image
        className="robot-art robot-art-dark"
        src="/cortex-robot-dark.png"
        width={887}
        height={887}
        alt=""
        sizes="(max-width: 860px) 148vw, 72vw"
        loading="eager"
      />
      <Image
        className="robot-art robot-art-light"
        src="/cortex-robot-light.png"
        width={887}
        height={887}
        alt=""
        sizes="(max-width: 860px) 148vw, 72vw"
        loading="eager"
      />
      <span className="robot-eye-glow" />
      <span className="robot-laser" />
    </div>
  );
}
