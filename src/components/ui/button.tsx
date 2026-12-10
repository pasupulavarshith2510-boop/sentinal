import type * as React from "react";

type Variant = "default" | "primary" | "amber" | "ghost" | "danger";
type Size = "default" | "sm" | "icon";

const variantClass: Record<Variant, string> = {
  default: "btn",
  primary: "btn btn-primary",
  amber: "btn btn-amber",
  ghost: "btn btn-ghost",
  danger: "btn btn-danger",
};

const sizeClass: Record<Size, string> = {
  default: "",
  sm: "btn-sm",
  icon: "btn-icon",
};

function Button({
  className = "",
  variant = "default",
  size = "default",
  type = "button",
  ...props
}: React.ComponentProps<"button"> & {
  variant?: Variant;
  size?: Size;
}) {
  return (
    <button
      type={type}
      className={[variantClass[variant], sizeClass[size], className]
        .filter(Boolean)
        .join(" ")}
      {...props}
    />
  );
}

export { Button };
