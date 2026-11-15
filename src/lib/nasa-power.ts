export interface NasaPowerParams {
  latitude: number;
  longitude: number;
  start: string;
  end: string;
  parameters: string[];
}

export async function fetchNasaPowerData(params: NasaPowerParams) {
  // Placeholder implementation for NASA POWER API integration
  return {
    params,
    data: {},
  };
}
