import {
  BedDoubleIcon, BusFrontIcon, CarFrontIcon, PlaneIcon, ReceiptTextIcon, TicketIcon, UtensilsIcon
} from "lucide-react";

import type { ExpenseCategory } from "../../../schema/trip-document";
import type { LucideIcon } from "lucide-react";

/**
 * One icon per budget category. Hotels, the rental car and food reuse the
 * icons of their own guides (Hotels, Driving, Restaurants), so a category
 * reads the same wherever it appears.
 */
export const EXPENSE_CATEGORY_ICONS: Record<ExpenseCategory, LucideIcon> = {
  accommodation: BedDoubleIcon,
  car_rental: CarFrontIcon,
  experiences: TicketIcon,
  flights: PlaneIcon,
  food: UtensilsIcon,
  other: ReceiptTextIcon,
  transport: BusFrontIcon,
};
