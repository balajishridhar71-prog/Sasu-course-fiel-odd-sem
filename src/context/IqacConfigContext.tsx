import React, { createContext, useContext } from 'react';
import {
  createDefaultTemplateConfig,
  type DigitalSignatureEntry,
  type DigitalSignaturesMap,
  type SignatureRole,
  type TemplateConfig,
} from '../types/iqac';

export interface IqacConfigContextValue {
  templateConfig: TemplateConfig;
  signatures: DigitalSignaturesMap;
  resolveSignatureForLabel: (label: string) => DigitalSignatureEntry | undefined;
  resolveTitle: (defaultTitle: string) => string;
  resolveSignatureLabel: (defaultLabel: string) => string;
}

const defaultConfig = createDefaultTemplateConfig();

function matchRoleFromLabel(label: string): SignatureRole | null {
  const l = (label || '').toLowerCase();
  if (l.includes('time-table') || l.includes('timetable')) return 'timetable_coordinator';
  if (l.includes('chief mentor')) return 'chief_mentor';
  if (l.includes('coordinator') || l.includes('co-ordinator')) return 'coordinator';
  if (l.includes('hod') || l.includes('head')) return 'hod';
  if (l.includes('faculty') || l.includes('in-charge') || l.includes('in charge')) return 'faculty';
  return null;
}

const IqacConfigContext = createContext<IqacConfigContextValue>({
  templateConfig: defaultConfig,
  signatures: {},
  resolveSignatureForLabel: () => undefined,
  resolveTitle: (t) => t,
  resolveSignatureLabel: (l) => l,
});

export const IqacConfigProvider: React.FC<{
  templateConfig: TemplateConfig;
  signatures: DigitalSignaturesMap;
  children: React.ReactNode;
}> = ({ templateConfig, signatures, children }) => {
  const value: IqacConfigContextValue = {
    templateConfig,
    signatures,
    resolveSignatureForLabel: (label: string) => {
      if (!templateConfig.showDigitalSignatures) return undefined;
      const role = matchRoleFromLabel(label);
      if (!role) return undefined;
      const entry = signatures[role];
      return entry?.dataUrl ? entry : undefined;
    },
    resolveTitle: (defaultTitle: string) => {
      const ov = templateConfig.titleOverrides?.[defaultTitle];
      return ov && ov.trim() ? ov : defaultTitle;
    },
    resolveSignatureLabel: (defaultLabel: string) => {
      const ov = templateConfig.signatureLabelOverrides?.[defaultLabel];
      return ov && ov.trim() ? ov : defaultLabel;
    },
  };

  return <IqacConfigContext.Provider value={value}>{children}</IqacConfigContext.Provider>;
};

export function useIqacConfig(): IqacConfigContextValue {
  return useContext(IqacConfigContext);
}
