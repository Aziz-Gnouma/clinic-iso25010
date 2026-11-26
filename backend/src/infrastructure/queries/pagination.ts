export interface PageRequest {
  page: number;
  pageSize: number;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export const skipOf = ({ page, pageSize }: PageRequest): number => (page - 1) * pageSize;

/** Escapes LIKE wildcards so user input is always matched literally. */
export const escapeLike = (value: string): string => value.replace(/[\\%_]/g, (c) => `\\${c}`);
