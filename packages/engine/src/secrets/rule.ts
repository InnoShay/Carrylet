export interface Rule {
  id: string;
  source: string;
  keywords: string[];
  entropy: number;
  group: number;
  except: string[];
  stopwords: string[];
}
