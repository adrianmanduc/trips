
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {

  public: {
    Tables: {
      itinerary_item_places: {
        Row: {
          created_at: string, item_id: string, place_id: string, sort_order: number, trip_id: string
        },
        ComputedFields: never,
        Insert: {
          created_at?: string, item_id: string, place_id: string, sort_order?: number, trip_id: string
        },
        Update: {
          created_at?: string, item_id?: string, place_id?: string, sort_order?: number, trip_id?: string
        },
        Relationships: [
          {
            foreignKeyName: "itinerary_item_places_item_fk",
            columns: ["trip_id", "item_id"],
            isOneToOne: false,
            referencedRelation: "itinerary_items",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "itinerary_item_places_place_fk",
            columns: ["trip_id", "place_id"],
            isOneToOne: false,
            referencedRelation: "trip_places",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "itinerary_item_places_trip_id_fkey",
            columns: ["trip_id"],
            isOneToOne: false,
            referencedRelation: "trips",
            referencedColumns: ["id"]
          }
        ]
      },
      itinerary_items: {
        Row: {
          accommodation_id: string | null, created_at: string, description: string | null, driving_plan_id: string | null, end_date: string | null, end_time: string | null, end_time_zone: string | null, google_place_id: string | null, id: string, links: NonNullable<Json>, location: string | null, priority: Database["public"]["Enums"]["item_priority"] | null, section_id: string, sort_order: number, start_date: string | null, start_time: string | null, start_time_zone: string | null, state: Database["public"]["Enums"]["item_state"], time_label: string | null, title: string, trip_id: string, type: Database["public"]["Enums"]["item_type"], updated_at: string, version: number
        },
        ComputedFields: never,
        Insert: {
          accommodation_id?: string | null, created_at?: string, description?: string | null, driving_plan_id?: string | null, end_date?: string | null, end_time?: string | null, end_time_zone?: string | null, google_place_id?: string | null, id?: string, links?: NonNullable<Json>, location?: string | null, priority?: Database["public"]["Enums"]["item_priority"] | null, section_id: string, sort_order: number, start_date?: string | null, start_time?: string | null, start_time_zone?: string | null, state?: Database["public"]["Enums"]["item_state"], time_label?: string | null, title: string, trip_id: string, type: Database["public"]["Enums"]["item_type"], updated_at?: string, version?: number
        },
        Update: {
          accommodation_id?: string | null, created_at?: string, description?: string | null, driving_plan_id?: string | null, end_date?: string | null, end_time?: string | null, end_time_zone?: string | null, google_place_id?: string | null, id?: string, links?: NonNullable<Json>, location?: string | null, priority?: Database["public"]["Enums"]["item_priority"] | null, section_id?: string, sort_order?: number, start_date?: string | null, start_time?: string | null, start_time_zone?: string | null, state?: Database["public"]["Enums"]["item_state"], time_label?: string | null, title?: string, trip_id?: string, type?: Database["public"]["Enums"]["item_type"], updated_at?: string, version?: number
        },
        Relationships: [
          {
            foreignKeyName: "itinerary_items_accommodation_fk",
            columns: ["trip_id", "accommodation_id"],
            isOneToOne: false,
            referencedRelation: "trip_accommodations",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "itinerary_items_driving_plan_fk",
            columns: ["trip_id", "driving_plan_id"],
            isOneToOne: false,
            referencedRelation: "trip_driving_plans",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "itinerary_items_section_fk",
            columns: ["trip_id", "section_id"],
            isOneToOne: false,
            referencedRelation: "trip_sections",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "itinerary_items_trip_id_fkey",
            columns: ["trip_id"],
            isOneToOne: false,
            referencedRelation: "trips",
            referencedColumns: ["id"]
          }
        ]
      },
      share_attempts: {
        Row: {
          attempts: number, bucket: string, window_start: string
        },
        ComputedFields: never,
        Insert: {
          attempts?: number, bucket: string, window_start: string
        },
        Update: {
          attempts?: number, bucket?: string, window_start?: string
        },
        Relationships: [

        ]
      },
      trip_accommodations: {
        Row: {
          address: string | null, area: string | null, breakfast: string | null, check_in_date: string | null, check_in_window: string | null, check_out_date: string | null, check_out_window: string | null, created_at: string, facilities: string | null, free_cancellation_until: string | null, id: string, kitchen: string | null, links: NonNullable<Json>, name: string, note: string | null, parking: string | null, place_id: string | null, reservation_url: string | null, sort_order: number, status: Database["public"]["Enums"]["booking_status"] | null, status_note: string | null, trip_id: string, updated_at: string, version: number
        },
        ComputedFields: never,
        Insert: {
          address?: string | null, area?: string | null, breakfast?: string | null, check_in_date?: string | null, check_in_window?: string | null, check_out_date?: string | null, check_out_window?: string | null, created_at?: string, facilities?: string | null, free_cancellation_until?: string | null, id?: string, kitchen?: string | null, links?: NonNullable<Json>, name: string, note?: string | null, parking?: string | null, place_id?: string | null, reservation_url?: string | null, sort_order?: number, status?: Database["public"]["Enums"]["booking_status"] | null, status_note?: string | null, trip_id: string, updated_at?: string, version?: number
        },
        Update: {
          address?: string | null, area?: string | null, breakfast?: string | null, check_in_date?: string | null, check_in_window?: string | null, check_out_date?: string | null, check_out_window?: string | null, created_at?: string, facilities?: string | null, free_cancellation_until?: string | null, id?: string, kitchen?: string | null, links?: NonNullable<Json>, name?: string, note?: string | null, parking?: string | null, place_id?: string | null, reservation_url?: string | null, sort_order?: number, status?: Database["public"]["Enums"]["booking_status"] | null, status_note?: string | null, trip_id?: string, updated_at?: string, version?: number
        },
        Relationships: [
          {
            foreignKeyName: "trip_accommodations_place_fk",
            columns: ["trip_id", "place_id"],
            isOneToOne: false,
            referencedRelation: "trip_places",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "trip_accommodations_trip_id_fkey",
            columns: ["trip_id"],
            isOneToOne: false,
            referencedRelation: "trips",
            referencedColumns: ["id"]
          }
        ]
      },
      trip_booking_items: {
        Row: {
          created_at: string, detail: string | null, id: string, link: string | null, name: string, section_id: string, sort_order: number, status: Database["public"]["Enums"]["booking_status"], trip_id: string, updated_at: string, version: number
        },
        ComputedFields: never,
        Insert: {
          created_at?: string, detail?: string | null, id?: string, link?: string | null, name: string, section_id: string, sort_order: number, status?: Database["public"]["Enums"]["booking_status"], trip_id: string, updated_at?: string, version?: number
        },
        Update: {
          created_at?: string, detail?: string | null, id?: string, link?: string | null, name?: string, section_id?: string, sort_order?: number, status?: Database["public"]["Enums"]["booking_status"], trip_id?: string, updated_at?: string, version?: number
        },
        Relationships: [
          {
            foreignKeyName: "trip_booking_items_section_fk",
            columns: ["trip_id", "section_id"],
            isOneToOne: false,
            referencedRelation: "trip_sections",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "trip_booking_items_trip_id_fkey",
            columns: ["trip_id"],
            isOneToOne: false,
            referencedRelation: "trips",
            referencedColumns: ["id"]
          }
        ]
      },
      trip_car_rentals: {
        Row: {
          company: string, created_at: string, drop_off_date: string, drop_off_location: string | null, drop_off_place_id: string | null, drop_off_time: string | null, id: string, links: NonNullable<Json>, notes: string | null, pick_up_date: string, pick_up_location: string | null, pick_up_place_id: string | null, pick_up_time: string | null, reservation_url: string | null, sort_order: number, status: Database["public"]["Enums"]["booking_status"] | null, trip_id: string, updated_at: string, vehicle: string | null, version: number
        },
        ComputedFields: never,
        Insert: {
          company: string, created_at?: string, drop_off_date: string, drop_off_location?: string | null, drop_off_place_id?: string | null, drop_off_time?: string | null, id?: string, links?: NonNullable<Json>, notes?: string | null, pick_up_date: string, pick_up_location?: string | null, pick_up_place_id?: string | null, pick_up_time?: string | null, reservation_url?: string | null, sort_order?: number, status?: Database["public"]["Enums"]["booking_status"] | null, trip_id: string, updated_at?: string, vehicle?: string | null, version?: number
        },
        Update: {
          company?: string, created_at?: string, drop_off_date?: string, drop_off_location?: string | null, drop_off_place_id?: string | null, drop_off_time?: string | null, id?: string, links?: NonNullable<Json>, notes?: string | null, pick_up_date?: string, pick_up_location?: string | null, pick_up_place_id?: string | null, pick_up_time?: string | null, reservation_url?: string | null, sort_order?: number, status?: Database["public"]["Enums"]["booking_status"] | null, trip_id?: string, updated_at?: string, vehicle?: string | null, version?: number
        },
        Relationships: [
          {
            foreignKeyName: "trip_car_rentals_drop_off_place_fk",
            columns: ["trip_id", "drop_off_place_id"],
            isOneToOne: false,
            referencedRelation: "trip_places",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "trip_car_rentals_pick_up_place_fk",
            columns: ["trip_id", "pick_up_place_id"],
            isOneToOne: false,
            referencedRelation: "trip_places",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "trip_car_rentals_trip_id_fkey",
            columns: ["trip_id"],
            isOneToOne: false,
            referencedRelation: "trips",
            referencedColumns: ["id"]
          }
        ]
      },
      trip_driving_plans: {
        Row: {
          created_at: string, destination_place_id: string | null, destination_text: string | null, distance: string | null, estimated_travel: string | null, id: string, links: NonNullable<Json>, notes: string | null, origin_place_id: string | null, origin_text: string | null, route_polyline: string | null, sort_order: number, title: string, trip_id: string, updated_at: string, version: number
        },
        ComputedFields: never,
        Insert: {
          created_at?: string, destination_place_id?: string | null, destination_text?: string | null, distance?: string | null, estimated_travel?: string | null, id?: string, links?: NonNullable<Json>, notes?: string | null, origin_place_id?: string | null, origin_text?: string | null, route_polyline?: string | null, sort_order?: number, title: string, trip_id: string, updated_at?: string, version?: number
        },
        Update: {
          created_at?: string, destination_place_id?: string | null, destination_text?: string | null, distance?: string | null, estimated_travel?: string | null, id?: string, links?: NonNullable<Json>, notes?: string | null, origin_place_id?: string | null, origin_text?: string | null, route_polyline?: string | null, sort_order?: number, title?: string, trip_id?: string, updated_at?: string, version?: number
        },
        Relationships: [
          {
            foreignKeyName: "trip_driving_plans_destination_fk",
            columns: ["trip_id", "destination_place_id"],
            isOneToOne: false,
            referencedRelation: "trip_places",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "trip_driving_plans_origin_fk",
            columns: ["trip_id", "origin_place_id"],
            isOneToOne: false,
            referencedRelation: "trip_places",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "trip_driving_plans_trip_id_fkey",
            columns: ["trip_id"],
            isOneToOne: false,
            referencedRelation: "trips",
            referencedColumns: ["id"]
          }
        ]
      },
      trip_driving_stops: {
        Row: {
          created_at: string, id: string, is_optional: boolean, label: string, parking_tip: string | null, place_id: string | null, plan_id: string, sort_order: number, trip_id: string, updated_at: string, version: number
        },
        ComputedFields: never,
        Insert: {
          created_at?: string, id?: string, is_optional?: boolean, label: string, parking_tip?: string | null, place_id?: string | null, plan_id: string, sort_order: number, trip_id: string, updated_at?: string, version?: number
        },
        Update: {
          created_at?: string, id?: string, is_optional?: boolean, label?: string, parking_tip?: string | null, place_id?: string | null, plan_id?: string, sort_order?: number, trip_id?: string, updated_at?: string, version?: number
        },
        Relationships: [
          {
            foreignKeyName: "trip_driving_stops_place_fk",
            columns: ["trip_id", "place_id"],
            isOneToOne: false,
            referencedRelation: "trip_places",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "trip_driving_stops_plan_fk",
            columns: ["trip_id", "plan_id"],
            isOneToOne: false,
            referencedRelation: "trip_driving_plans",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "trip_driving_stops_trip_id_fkey",
            columns: ["trip_id"],
            isOneToOne: false,
            referencedRelation: "trips",
            referencedColumns: ["id"]
          }
        ]
      },
      trip_notes: {
        Row: {
          created_at: string, id: string, item_id: string | null, kind: Database["public"]["Enums"]["note_kind"], section_id: string | null, sort_order: number, text: string, trip_id: string, updated_at: string, version: number, visibility: Database["public"]["Enums"]["content_visibility"]
        },
        ComputedFields: never,
        Insert: {
          created_at?: string, id?: string, item_id?: string | null, kind?: Database["public"]["Enums"]["note_kind"], section_id?: string | null, sort_order: number, text: string, trip_id: string, updated_at?: string, version?: number, visibility?: Database["public"]["Enums"]["content_visibility"]
        },
        Update: {
          created_at?: string, id?: string, item_id?: string | null, kind?: Database["public"]["Enums"]["note_kind"], section_id?: string | null, sort_order?: number, text?: string, trip_id?: string, updated_at?: string, version?: number, visibility?: Database["public"]["Enums"]["content_visibility"]
        },
        Relationships: [
          {
            foreignKeyName: "trip_notes_item_fk",
            columns: ["trip_id", "item_id"],
            isOneToOne: false,
            referencedRelation: "itinerary_items",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "trip_notes_section_fk",
            columns: ["trip_id", "section_id"],
            isOneToOne: false,
            referencedRelation: "trip_sections",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "trip_notes_trip_id_fkey",
            columns: ["trip_id"],
            isOneToOne: false,
            referencedRelation: "trips",
            referencedColumns: ["id"]
          }
        ]
      },
      trip_operations: {
        Row: {
          actor: string | null, created_at: string, kind: string, op_key: string, trip_id: string | null, workspace_id: string
        },
        ComputedFields: never,
        Insert: {
          actor?: string | null, created_at?: string, kind: string, op_key: string, trip_id?: string | null, workspace_id: string
        },
        Update: {
          actor?: string | null, created_at?: string, kind?: string, op_key?: string, trip_id?: string | null, workspace_id?: string
        },
        Relationships: [
          {
            foreignKeyName: "trip_operations_trip_id_fkey",
            columns: ["trip_id"],
            isOneToOne: false,
            referencedRelation: "trips",
            referencedColumns: ["id"]
          }, {
            foreignKeyName: "trip_operations_workspace_id_fkey",
            columns: ["workspace_id"],
            isOneToOne: false,
            referencedRelation: "workspaces",
            referencedColumns: ["id"]
          }
        ]
      },
      trip_place_fetches: {
        Row: {
          fetched_at: string, place_id: string, trip_id: string
        },
        ComputedFields: never,
        Insert: {
          fetched_at?: string, place_id: string, trip_id: string
        },
        Update: {
          fetched_at?: string, place_id?: string, trip_id?: string
        },
        Relationships: [
          {
            foreignKeyName: "trip_place_fetches_trip_id_place_id_fkey",
            columns: ["trip_id", "place_id"],
            isOneToOne: true,
            referencedRelation: "trip_places",
            referencedColumns: ["trip_id", "id"]
          }
        ]
      },
      trip_places: {
        Row: {
          address: string | null, coordinate_source: Database["public"]["Enums"]["coordinate_source"] | null, created_at: string, google_place_id: string | null, id: string, kind: Database["public"]["Enums"]["place_kind"], lat: number | null, links: NonNullable<Json>, lng: number | null, locality: string | null, maps_url: string | null, meal_types: (string)[], name: string, notes: string | null, sort_order: number, trip_id: string, updated_at: string, version: number
        },
        ComputedFields: never,
        Insert: {
          address?: string | null, coordinate_source?: Database["public"]["Enums"]["coordinate_source"] | null, created_at?: string, google_place_id?: string | null, id?: string, kind?: Database["public"]["Enums"]["place_kind"], lat?: number | null, links?: NonNullable<Json>, lng?: number | null, locality?: string | null, maps_url?: string | null, meal_types?: (string)[], name: string, notes?: string | null, sort_order?: number, trip_id: string, updated_at?: string, version?: number
        },
        Update: {
          address?: string | null, coordinate_source?: Database["public"]["Enums"]["coordinate_source"] | null, created_at?: string, google_place_id?: string | null, id?: string, kind?: Database["public"]["Enums"]["place_kind"], lat?: number | null, links?: NonNullable<Json>, lng?: number | null, locality?: string | null, maps_url?: string | null, meal_types?: (string)[], name?: string, notes?: string | null, sort_order?: number, trip_id?: string, updated_at?: string, version?: number
        },
        Relationships: [
          {
            foreignKeyName: "trip_places_trip_id_fkey",
            columns: ["trip_id"],
            isOneToOne: false,
            referencedRelation: "trips",
            referencedColumns: ["id"]
          }
        ]
      },
      trip_private_details: {
        Row: {
          accommodation_id: string | null, booking_item_id: string | null, car_rental_id: string | null, category: Database["public"]["Enums"]["private_detail_category"], created_at: string, driving_plan_id: string | null, fields: NonNullable<Json>, id: string, item_id: string | null, place_id: string | null, section_id: string | null, sort_order: number, trip_id: string, updated_at: string, version: number
        },
        ComputedFields: never,
        Insert: {
          accommodation_id?: string | null, booking_item_id?: string | null, car_rental_id?: string | null, category: Database["public"]["Enums"]["private_detail_category"], created_at?: string, driving_plan_id?: string | null, fields: NonNullable<Json>, id?: string, item_id?: string | null, place_id?: string | null, section_id?: string | null, sort_order?: number, trip_id: string, updated_at?: string, version?: number
        },
        Update: {
          accommodation_id?: string | null, booking_item_id?: string | null, car_rental_id?: string | null, category?: Database["public"]["Enums"]["private_detail_category"], created_at?: string, driving_plan_id?: string | null, fields?: NonNullable<Json>, id?: string, item_id?: string | null, place_id?: string | null, section_id?: string | null, sort_order?: number, trip_id?: string, updated_at?: string, version?: number
        },
        Relationships: [
          {
            foreignKeyName: "trip_private_details_accommodation_fk",
            columns: ["trip_id", "accommodation_id"],
            isOneToOne: false,
            referencedRelation: "trip_accommodations",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "trip_private_details_booking_item_fk",
            columns: ["trip_id", "booking_item_id"],
            isOneToOne: false,
            referencedRelation: "trip_booking_items",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "trip_private_details_car_rental_fk",
            columns: ["trip_id", "car_rental_id"],
            isOneToOne: false,
            referencedRelation: "trip_car_rentals",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "trip_private_details_driving_plan_fk",
            columns: ["trip_id", "driving_plan_id"],
            isOneToOne: false,
            referencedRelation: "trip_driving_plans",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "trip_private_details_item_fk",
            columns: ["trip_id", "item_id"],
            isOneToOne: false,
            referencedRelation: "itinerary_items",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "trip_private_details_place_fk",
            columns: ["trip_id", "place_id"],
            isOneToOne: false,
            referencedRelation: "trip_places",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "trip_private_details_section_fk",
            columns: ["trip_id", "section_id"],
            isOneToOne: false,
            referencedRelation: "trip_sections",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "trip_private_details_trip_id_fkey",
            columns: ["trip_id"],
            isOneToOne: false,
            referencedRelation: "trips",
            referencedColumns: ["id"]
          }
        ]
      },
      trip_resources: {
        Row: {
          created_at: string, description: string | null, id: string, kind: Database["public"]["Enums"]["resource_kind"], sort_order: number, title: string, trip_id: string, updated_at: string, url: string, version: number, visibility: Database["public"]["Enums"]["content_visibility"]
        },
        ComputedFields: never,
        Insert: {
          created_at?: string, description?: string | null, id?: string, kind?: Database["public"]["Enums"]["resource_kind"], sort_order: number, title: string, trip_id: string, updated_at?: string, url: string, version?: number, visibility?: Database["public"]["Enums"]["content_visibility"]
        },
        Update: {
          created_at?: string, description?: string | null, id?: string, kind?: Database["public"]["Enums"]["resource_kind"], sort_order?: number, title?: string, trip_id?: string, updated_at?: string, url?: string, version?: number, visibility?: Database["public"]["Enums"]["content_visibility"]
        },
        Relationships: [
          {
            foreignKeyName: "trip_resources_trip_id_fkey",
            columns: ["trip_id"],
            isOneToOne: false,
            referencedRelation: "trips",
            referencedColumns: ["id"]
          }
        ]
      },
      trip_section_weather_places: {
        Row: {
          created_at: string, place_id: string, section_id: string, sort_order: number, trip_id: string
        },
        ComputedFields: never,
        Insert: {
          created_at?: string, place_id: string, section_id: string, sort_order?: number, trip_id: string
        },
        Update: {
          created_at?: string, place_id?: string, section_id?: string, sort_order?: number, trip_id?: string
        },
        Relationships: [
          {
            foreignKeyName: "trip_section_weather_places_place_fk",
            columns: ["trip_id", "place_id"],
            isOneToOne: false,
            referencedRelation: "trip_places",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "trip_section_weather_places_section_fk",
            columns: ["trip_id", "section_id"],
            isOneToOne: false,
            referencedRelation: "trip_sections",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "trip_section_weather_places_trip_id_fkey",
            columns: ["trip_id"],
            isOneToOne: false,
            referencedRelation: "trips",
            referencedColumns: ["id"]
          }
        ]
      },
      trip_sections: {
        Row: {
          accommodation_id: string | null, booking_note: string | null, created_at: string, date: string | null, details: NonNullable<Json>, driving_plan_id: string | null, id: string, overnight_kind: Database["public"]["Enums"]["overnight_kind"] | null, overnight_label: string | null, pace: Database["public"]["Enums"]["section_pace"] | null, parking_place_id: string | null, rhythm_note: string | null, sort_order: number, start_text: string | null, summary: string | null, theme_tag: string | null, time_zone: string | null, title: string, travel_text: string | null, trip_id: string, updated_at: string, version: number
        },
        ComputedFields: never,
        Insert: {
          accommodation_id?: string | null, booking_note?: string | null, created_at?: string, date?: string | null, details?: NonNullable<Json>, driving_plan_id?: string | null, id?: string, overnight_kind?: Database["public"]["Enums"]["overnight_kind"] | null, overnight_label?: string | null, pace?: Database["public"]["Enums"]["section_pace"] | null, parking_place_id?: string | null, rhythm_note?: string | null, sort_order: number, start_text?: string | null, summary?: string | null, theme_tag?: string | null, time_zone?: string | null, title: string, travel_text?: string | null, trip_id: string, updated_at?: string, version?: number
        },
        Update: {
          accommodation_id?: string | null, booking_note?: string | null, created_at?: string, date?: string | null, details?: NonNullable<Json>, driving_plan_id?: string | null, id?: string, overnight_kind?: Database["public"]["Enums"]["overnight_kind"] | null, overnight_label?: string | null, pace?: Database["public"]["Enums"]["section_pace"] | null, parking_place_id?: string | null, rhythm_note?: string | null, sort_order?: number, start_text?: string | null, summary?: string | null, theme_tag?: string | null, time_zone?: string | null, title?: string, travel_text?: string | null, trip_id?: string, updated_at?: string, version?: number
        },
        Relationships: [
          {
            foreignKeyName: "trip_sections_accommodation_fk",
            columns: ["trip_id", "accommodation_id"],
            isOneToOne: false,
            referencedRelation: "trip_accommodations",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "trip_sections_driving_plan_fk",
            columns: ["trip_id", "driving_plan_id"],
            isOneToOne: false,
            referencedRelation: "trip_driving_plans",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "trip_sections_parking_place_fk",
            columns: ["trip_id", "parking_place_id"],
            isOneToOne: false,
            referencedRelation: "trip_places",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "trip_sections_trip_id_fkey",
            columns: ["trip_id"],
            isOneToOne: false,
            referencedRelation: "trips",
            referencedColumns: ["id"]
          }
        ]
      },
      trip_share_links: {
        Row: {
          access_level: Database["public"]["Enums"]["share_access_level"], created_at: string, created_by: string | null, enabled: boolean, expires_at: string | null, id: string, last_used_at: string | null, name: string, password_hash: string | null, revision: number, trip_id: string, updated_at: string
        },
        ComputedFields: never,
        Insert: {
          access_level: Database["public"]["Enums"]["share_access_level"], created_at?: string, created_by?: string | null, enabled?: boolean, expires_at?: string | null, id?: string, last_used_at?: string | null, name: string, password_hash?: string | null, revision?: number, trip_id: string, updated_at?: string
        },
        Update: {
          access_level?: Database["public"]["Enums"]["share_access_level"], created_at?: string, created_by?: string | null, enabled?: boolean, expires_at?: string | null, id?: string, last_used_at?: string | null, name?: string, password_hash?: string | null, revision?: number, trip_id?: string, updated_at?: string
        },
        Relationships: [
          {
            foreignKeyName: "trip_share_links_trip_id_fkey",
            columns: ["trip_id"],
            isOneToOne: false,
            referencedRelation: "trips",
            referencedColumns: ["id"]
          }
        ]
      },
      trip_snapshots: {
        Row: {
          created_at: string, created_by: string | null, document: NonNullable<Json>, id: string, kind: string, name: string | null, schema_version: number, trip_id: string, trip_revision: number
        },
        ComputedFields: never,
        Insert: {
          created_at?: string, created_by?: string | null, document: NonNullable<Json>, id?: string, kind: string, name?: string | null, schema_version: number, trip_id: string, trip_revision: number
        },
        Update: {
          created_at?: string, created_by?: string | null, document?: NonNullable<Json>, id?: string, kind?: string, name?: string | null, schema_version?: number, trip_id?: string, trip_revision?: number
        },
        Relationships: [
          {
            foreignKeyName: "trip_snapshots_trip_id_fkey",
            columns: ["trip_id"],
            isOneToOne: false,
            referencedRelation: "trips",
            referencedColumns: ["id"]
          }
        ]
      },
      trip_todo_categories: {
        Row: {
          created_at: string, id: string, is_urgent: boolean, sort_order: number, subtitle: string | null, title: string, trip_id: string, updated_at: string, version: number
        },
        ComputedFields: never,
        Insert: {
          created_at?: string, id?: string, is_urgent?: boolean, sort_order: number, subtitle?: string | null, title: string, trip_id: string, updated_at?: string, version?: number
        },
        Update: {
          created_at?: string, id?: string, is_urgent?: boolean, sort_order?: number, subtitle?: string | null, title?: string, trip_id?: string, updated_at?: string, version?: number
        },
        Relationships: [
          {
            foreignKeyName: "trip_todo_categories_trip_id_fkey",
            columns: ["trip_id"],
            isOneToOne: false,
            referencedRelation: "trips",
            referencedColumns: ["id"]
          }
        ]
      },
      trip_todos: {
        Row: {
          category_id: string | null, completed_at: string | null, completed_by: string | null, created_at: string, details: string | null, due_date: string | null, id: string, section_id: string | null, sort_order: number, status: Database["public"]["Enums"]["todo_status"], title: string, trip_id: string, updated_at: string, version: number, visibility: Database["public"]["Enums"]["content_visibility"]
        },
        ComputedFields: never,
        Insert: {
          category_id?: string | null, completed_at?: string | null, completed_by?: string | null, created_at?: string, details?: string | null, due_date?: string | null, id?: string, section_id?: string | null, sort_order: number, status?: Database["public"]["Enums"]["todo_status"], title: string, trip_id: string, updated_at?: string, version?: number, visibility?: Database["public"]["Enums"]["content_visibility"]
        },
        Update: {
          category_id?: string | null, completed_at?: string | null, completed_by?: string | null, created_at?: string, details?: string | null, due_date?: string | null, id?: string, section_id?: string | null, sort_order?: number, status?: Database["public"]["Enums"]["todo_status"], title?: string, trip_id?: string, updated_at?: string, version?: number, visibility?: Database["public"]["Enums"]["content_visibility"]
        },
        Relationships: [
          {
            foreignKeyName: "trip_todos_category_fk",
            columns: ["trip_id", "category_id"],
            isOneToOne: false,
            referencedRelation: "trip_todo_categories",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "trip_todos_section_fk",
            columns: ["trip_id", "section_id"],
            isOneToOne: false,
            referencedRelation: "trip_sections",
            referencedColumns: ["trip_id", "id"]
          }, {
            foreignKeyName: "trip_todos_trip_id_fkey",
            columns: ["trip_id"],
            isOneToOne: false,
            referencedRelation: "trips",
            referencedColumns: ["id"]
          }
        ]
      },
      trips: {
        Row: {
          countries: (string)[], created_at: string, created_by: string | null, end_date: string | null, id: string, rents_car: boolean, revision: number, slug: string, start_date: string | null, status: Database["public"]["Enums"]["trip_status"], summary: string | null, time_zone: string, title: string, updated_at: string, window_month: number | null, window_year: number | null, workspace_id: string
        },
        ComputedFields: never,
        Insert: {
          countries?: (string)[], created_at?: string, created_by?: string | null, end_date?: string | null, id?: string, rents_car?: boolean, revision?: number, slug: string, start_date?: string | null, status?: Database["public"]["Enums"]["trip_status"], summary?: string | null, time_zone?: string, title: string, updated_at?: string, window_month?: number | null, window_year?: number | null, workspace_id: string
        },
        Update: {
          countries?: (string)[], created_at?: string, created_by?: string | null, end_date?: string | null, id?: string, rents_car?: boolean, revision?: number, slug?: string, start_date?: string | null, status?: Database["public"]["Enums"]["trip_status"], summary?: string | null, time_zone?: string, title?: string, updated_at?: string, window_month?: number | null, window_year?: number | null, workspace_id?: string
        },
        Relationships: [
          {
            foreignKeyName: "trips_workspace_id_fkey",
            columns: ["workspace_id"],
            isOneToOne: false,
            referencedRelation: "workspaces",
            referencedColumns: ["id"]
          }
        ]
      },
      usage_counters: {
        Row: {
          kind: string, period_start: string, scope: string, used: number
        },
        ComputedFields: never,
        Insert: {
          kind: string, period_start: string, scope: string, used?: number
        },
        Update: {
          kind?: string, period_start?: string, scope?: string, used?: number
        },
        Relationships: [

        ]
      },
      user_preferences: {
        Row: {
          created_at: string, key: string, updated_at: string, user_id: string, value: NonNullable<Json>
        },
        ComputedFields: never,
        Insert: {
          created_at?: string, key: string, updated_at?: string, user_id: string, value: NonNullable<Json>
        },
        Update: {
          created_at?: string, key?: string, updated_at?: string, user_id?: string, value?: NonNullable<Json>
        },
        Relationships: [

        ]
      },
      workspace_members: {
        Row: {
          created_at: string, role: Database["public"]["Enums"]["workspace_role"], user_id: string, workspace_id: string
        },
        ComputedFields: never,
        Insert: {
          created_at?: string, role?: Database["public"]["Enums"]["workspace_role"], user_id: string, workspace_id: string
        },
        Update: {
          created_at?: string, role?: Database["public"]["Enums"]["workspace_role"], user_id?: string, workspace_id?: string
        },
        Relationships: [
          {
            foreignKeyName: "workspace_members_workspace_id_fkey",
            columns: ["workspace_id"],
            isOneToOne: false,
            referencedRelation: "workspaces",
            referencedColumns: ["id"]
          }
        ]
      },
      workspaces: {
        Row: {
          created_at: string, id: string, name: string, updated_at: string
        },
        ComputedFields: never,
        Insert: {
          created_at?: string, id?: string, name: string, updated_at?: string
        },
        Update: {
          created_at?: string, id?: string, name?: string, updated_at?: string
        },
        Relationships: [

        ]
      }
    },
    Views: Record<never, never>,
    Functions: {
      create_workspace:
      { Args: { p_name: string, p_owner: string }, Returns: string },
      existing_user_ids:
      { Args: { p_ids: (string)[] }, Returns: (string)[] },
      highlights_trip_snapshot:
      { Args: { p_trip_id: string, p_workspace_id: string }, Returns: Json },
      is_country_list:
      { Args: { p_codes: (string)[] }, Returns: boolean },
      is_link_list:
      { Args: { p_value: Json }, Returns: boolean },
      is_valid_time_zone:
      { Args: { p_zone: string }, Returns: boolean },
      my_workspaces:
      { Args: Record<PropertyKey, never>,
        Returns: {
          role: Database["public"]["Enums"]["workspace_role"], workspace_id: string, workspace_name: string
        }[] },
      share_attempt_hit:
      { Args: { p_bucket: string, p_limit: number, p_window_seconds: number }, Returns: boolean },
      share_link_create:
      { Args: { p_access_level: Database["public"]["Enums"]["share_access_level"], p_actor: string, p_link_id: string, p_name: string, p_password_hash: string, p_trip_id: string, p_workspace_id: string }, Returns: undefined },
      share_link_delete:
      { Args: { p_link_id: string, p_trip_id: string, p_workspace_id: string }, Returns: undefined },
      share_link_lookup:
      { Args: { p_link_id: string },
        Returns: {
          access_level: Database["public"]["Enums"]["share_access_level"], enabled: boolean, expires_at: string, link_id: string, password_hash: string, revision: number, trip_id: string, workspace_id: string
        }[] },
      share_link_touch:
      { Args: { p_link_id: string }, Returns: undefined },
      share_link_update:
      { Args: { p_access_level?: Database["public"]["Enums"]["share_access_level"], p_enabled?: boolean, p_link_id: string, p_name?: string, p_password_hash?: string, p_trip_id: string, p_workspace_id: string }, Returns: undefined },
      share_links_list:
      { Args: { p_trip_id: string, p_workspace_id: string },
        Returns: {
          access_level: Database["public"]["Enums"]["share_access_level"], created_at: string, enabled: boolean, id: string, last_used_at: string, name: string
        }[] },
      trip_apply_changes:
      { Args: { p_actor: string, p_changes: Json, p_expected_revision: number, p_trip_id: string, p_workspace_id: string }, Returns: number },
      trip_child_tables:
      { Args: Record<PropertyKey, never>,
        Returns: {
          defaults: Json, snapshot_key: string, table_name: string
        }[] },
      trip_create_from_snapshot:
      { Args: { p_actor: string, p_kind: string, p_op_key: string, p_snapshot: Json, p_workspace_id: string }, Returns: string },
      trip_delete:
      { Args: { p_expected_revision: number, p_trip_id: string, p_workspace_id: string }, Returns: undefined },
      trip_lock:
      { Args: { p_trip_id: string, p_workspace_id: string }, Returns: number },
      trip_mutable_columns:
      { Args: { p_table: string }, Returns: (string)[] },
      trip_place_fetch_dates:
      { Args: { p_trip_id: string, p_workspace_id: string },
        Returns: {
          fetched_at: string, place_id: string
        }[] },
      trip_places_expire_coordinates:
      { Args: { p_before: string }, Returns: number },
      trip_places_keep_fetched:
      { Args: { p_fetches: Json, p_trip_id: string, p_workspace_id: string }, Returns: undefined },
      trip_places_mark_fetched:
      { Args: { p_place_ids: (string)[], p_trip_id: string, p_workspace_id: string }, Returns: undefined },
      trip_places_stale:
      { Args: { p_before: string, p_limit: number, p_trip_id: string, p_workspace_id: string },
        Returns: {
          google_place_id: string, id: string
        }[] },
      trip_replace_from_snapshot:
      { Args: { p_actor: string, p_expected_revision: number, p_snapshot: Json, p_trip_id: string, p_workspace_id: string }, Returns: number },
      trip_set_todo_status:
      { Args: { p_actor: string, p_status: Database["public"]["Enums"]["todo_status"], p_todo_id: string, p_trip_id: string, p_workspace_id: string }, Returns: Json },
      trip_snapshot:
      { Args: { p_trip_id: string, p_workspace_id: string }, Returns: Json },
      trip_snapshot_delete:
      { Args: { p_snapshot_id: string, p_trip_id: string, p_workspace_id: string }, Returns: undefined },
      trip_snapshot_get:
      { Args: { p_snapshot_id: string, p_trip_id: string, p_workspace_id: string }, Returns: Json },
      trip_snapshot_save:
      { Args: { p_actor: string, p_document: Json, p_expected_revision: number, p_keep_snapshot_id?: string, p_kind: string, p_name: string, p_snapshot_id: string, p_trip_id: string, p_workspace_id: string }, Returns: undefined },
      trip_snapshots_list:
      { Args: { p_trip_id: string, p_workspace_id: string },
        Returns: {
          created_at: string, created_by: string, id: string, kind: string, name: string, trip_revision: number
        }[] },
      trip_validate:
      { Args: { p_trip_id: string }, Returns: undefined },
      usage_claim:
      { Args: { p_count: number, p_kind: string, p_limits: (number)[], p_periods: (string)[], p_scopes: (string)[] }, Returns: boolean },
      usage_forget:
      { Args: { p_before: string }, Returns: number }
    },
    Enums: {
      booking_status: "booked_paid" | "booked" | "required" | "optional" | "no_booking" | "pending", content_visibility: "shareable" | "private", coordinate_source: "manual" | "maps_url" | "import" | "google_places", item_priority: "must" | "flexible" | "optional" | "booked", item_state: "idea" | "tentative" | "confirmed", item_type: "flight" | "drive" | "lodging" | "activity" | "venue" | "meal" | "note", note_kind: "note" | "tip" | "warning" | "decision" | "preference" | "open_question" | "idea", overnight_kind: "place" | "in_transit" | "none", place_kind: "restaurant" | "cafe" | "attraction" | "parking" | "weather" | "lodging" | "airport" | "stop" | "other", private_detail_category: "price" | "personal" | "booking_reference" | "private_note" | "budget_settings", resource_kind: "google_drive" | "link", section_pace: "relaxed" | "moderate" | "busy" | "travel_day" | "flexible", share_access_level: "full" | "highlights", todo_status: "open" | "done", trip_status: "draft" | "planned" | "archived", workspace_role: "owner" | "admin"
    },
    CompositeTypes: Record<never, never>
  }
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
    Row: infer R
  }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
    Insert: infer I
  }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
    Update: infer U
  }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      booking_status: ["booked_paid", "booked", "required", "optional", "no_booking", "pending"], content_visibility: ["shareable", "private"], coordinate_source: ["manual", "maps_url", "import", "google_places"], item_priority: ["must", "flexible", "optional", "booked"], item_state: ["idea", "tentative", "confirmed"], item_type: ["flight", "drive", "lodging", "activity", "venue", "meal", "note"], note_kind: ["note", "tip", "warning", "decision", "preference", "open_question", "idea"], overnight_kind: ["place", "in_transit", "none"], place_kind: ["restaurant", "cafe", "attraction", "parking", "weather", "lodging", "airport", "stop", "other"], private_detail_category: ["price", "personal", "booking_reference", "private_note", "budget_settings"], resource_kind: ["google_drive", "link"], section_pace: ["relaxed", "moderate", "busy", "travel_day", "flexible"], share_access_level: ["full", "highlights"], todo_status: ["open", "done"], trip_status: ["draft", "planned", "archived"], workspace_role: ["owner", "admin"]
    }
  }
} as const;
