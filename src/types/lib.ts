import type { LucideProps } from "lucide-react";
import type {
  Control, FieldPath, FieldValues, RegisterOptions
} from "react-hook-form";

// Lucide
export type IconProps = LucideProps;

// React Hook Form
export type ReactHookFormFieldProps<T extends FieldValues> = {
  name: FieldPath<T>,
  control: Control<T>,
  rules?: RegisterOptions<T>
};

export type FormFieldValues = FieldValues;
