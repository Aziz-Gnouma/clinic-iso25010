import { ConsultationNote } from './consultation-note';

export interface ConsultationNoteRepository {
  add(note: ConsultationNote): Promise<void>;
}

export const CONSULTATION_NOTE_REPOSITORY = Symbol('ConsultationNoteRepository');
