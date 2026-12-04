import { SiteSettings, Project, ExperienceItem, EducationItem, MediaAsset } from '../types';
import migratedSnapshot from './migratedSnapshot.json';

interface MigratedSnapshotShape {
  settings: SiteSettings;
  projects: Project[];
  experience: ExperienceItem[];
  education: EducationItem[];
  media?: MediaAsset[];
}

const snapshot = migratedSnapshot as MigratedSnapshotShape;

export const initialSiteSettings: SiteSettings = snapshot.settings;

export const initialProjects: Project[] = Array.isArray(snapshot.projects)
  ? snapshot.projects
  : [];

export const initialExperience: ExperienceItem[] = Array.isArray(snapshot.experience)
  ? snapshot.experience
  : [];

export const initialEducation: EducationItem[] = Array.isArray(snapshot.education)
  ? snapshot.education
  : [];

export const initialMediaAssets: MediaAsset[] = Array.isArray(snapshot.media)
  ? snapshot.media
  : [];
