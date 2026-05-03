export type OutputFormat = 'png' | 'jpeg' | 'webp';

export type Crop = {
  id: string;
  name: string;
  source: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  output: {
    width: number;
    height: number;
    fit: 'contain' | 'cover';
    padding: number;
    background: string;
    format?: OutputFormat;
  };
  filename: string;
};

export type ImageDetails = {
  id: string;
  filename: string;
  width: number;
  height: number;
  previewUrl: string;
};

export type Preset = {
  id: string;
  name: string;
  width: number;
  height: number;
};
