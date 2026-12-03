import type { ComponentPropsWithRef, ReactNode, Ref } from "react";
import { ChevronLeft } from "lucide-react";

type ControlProps = ComponentPropsWithRef<"button"> & { tone?: "quiet" | "accent" | "icon" };

export function Control({ tone = "quiet", className, type = "button", title, ...props }: ControlProps) {
  return <button {...props} type={type} title={title ?? (tone === "icon" ? props["aria-label"] : undefined)} className={className} data-control={tone} />;
}

export function SurfaceHeading({ title, back, children, titleRef }: {
  title: ReactNode;
  titleRef?: Ref<HTMLHeadingElement>;
  back?: { label: string; action: () => void };
  children?: ReactNode;
}) {
  return <header className="panel-heading experience-heading">
    {back && <Control tone="icon" className="experience-back" aria-label={back.label} onClick={back.action}>
      <ChevronLeft size={19} aria-hidden="true" />
    </Control>}
    <h1 ref={titleRef} tabIndex={titleRef ? -1 : undefined}>{title}</h1>
    {children && <div className="experience-heading-actions">{children}</div>}
  </header>;
}

export function Field(props: ComponentPropsWithRef<"input">) {
  return <input {...props} data-field />;
}

export function ViewMessage({ children, action, role }: {
  children: ReactNode; action?: ReactNode; role?: "alert" | "status";
}) {
  return <div className="experience-message" role={role}><p>{children}</p>{action}</div>;
}
