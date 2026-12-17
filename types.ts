
export interface Service {
  id: string;
  name: string;
  description: string;
  price: number;
  duration: number; // in minutes
  category: 'hair' | 'beard' | 'combo' | 'other';
}

export interface Barber {
  id: string;
  name: string;
  photo: string;
  specialties: string[];
  rating: number;
  available: boolean;
}
