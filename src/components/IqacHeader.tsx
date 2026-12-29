import React from 'react';
import { useIqacConfig } from '../context/IqacConfigContext';

export const IqacBoxHeader: React.FC<{
  title: string;
  compact?: boolean;
}> = ({ title, compact = false }) => {
  const { templateConfig, resolveTitle } = useIqacConfig();
  const displayTitle = title ? resolveTitle(title) : '';
  const iqacText = templateConfig.institutionCellText || 'INTERNAL QUALITY ASSURANCE CELL';

  return (
    <div className="iqac-header-box mb-2">
      <div className="px-2 pt-1.5 pb-1 flex justify-center items-center iqac-header-divider bg-white">
        <img
          src="/assets/emblems/sasurie_naac_25_strip.png"
          alt="Sasurie College of Engineering — NAAC Accredited Institution — 25 Years Silver Jubilee"
          className={compact ? 'h-[48px] w-auto object-contain max-w-full' : 'h-[58px] w-auto object-contain max-w-full'}
          referrerPolicy="no-referrer"
        />
      </div>
      <div className="text-center font-bold text-[12.5px] tracking-wide py-0.5 iqac-header-divider">
        {iqacText}
      </div>
      {displayTitle && (
        <div className="text-center font-bold text-[12.5px] tracking-wide py-0.5 uppercase underline underline-offset-2">
          {displayTitle}
        </div>
      )}
    </div>
  );
};

export const IqacTocHeader: React.FC<{
  department: string;
}> = ({ department }) => {
  const { templateConfig } = useIqacConfig();
  const deptUpper = (templateConfig.departmentLineOverride || department || 'CIVIL ENGINEERING').toUpperCase();
  const deptLine = deptUpper.startsWith('DEPARTMENT') ? deptUpper : `DEPARTMENT OF ${deptUpper}`;
  const iqacText = templateConfig.institutionCellText || 'INTERNAL QUALITY ASSURANCE CELL';
  const heading1 = templateConfig.tocHeadingLine1 || 'TABLE OF CONTENTS FOR COURSE FILE';
  const heading2 = templateConfig.tocHeadingLine2 || 'THEORY';

  return (
    <div className="text-center mb-2">
      <div className="flex justify-center mb-1">
        <img
          src="/assets/emblems/sasurie_toc_logo.png"
          alt="Sasurie College of Engineering Autonomous"
          className="h-[58px] w-auto object-contain"
          referrerPolicy="no-referrer"
        />
      </div>
      <div className="font-bold text-[12px] underline underline-offset-2 leading-tight">
        {iqacText}
      </div>
      <div className="font-bold text-[12px] underline underline-offset-2 leading-tight">
        {deptLine}
      </div>
      <div className="font-bold text-[12px] underline underline-offset-2 leading-tight">
        {heading1}
      </div>
      {heading2 && (
        <div className="font-bold text-[12px] underline underline-offset-2 leading-tight">
          {heading2}
        </div>
      )}
    </div>
  );
};

export const IqacCiatHeader: React.FC<{
  department: string;
  academicYear: string;
}> = ({ department, academicYear }) => {
  const { templateConfig } = useIqacConfig();
  const deptText = templateConfig.departmentLineOverride || department || 'Civil Engineering';

  return (
    <table className="iqac-table text-[11px] mb-0">
      <tbody>
        <tr>
          <td rowSpan={2} className="w-[62%] py-1.5 px-2 text-center align-middle">
            <img
              src="/assets/emblems/sasurie_ciat_logo.png"
              alt="Sasurie College of Engineering Autonomous"
              className="h-[46px] w-auto object-contain mx-auto"
              referrerPolicy="no-referrer"
            />
          </td>
          <td className="w-[38%] font-bold text-center text-[11.5px] py-1">
            Dept.: {deptText}
          </td>
        </tr>
        <tr>
          <td className="font-bold text-center text-[11px] py-1">
            Ac.Yr. : {academicYear || '2026 – 2027 (ODD)'}
          </td>
        </tr>
      </tbody>
    </table>
  );
};

export const SignatureFooter: React.FC<{
  labels: string[];
  className?: string;
}> = ({ labels, className = '' }) => {
  const { resolveSignatureForLabel, resolveSignatureLabel } = useIqacConfig();

  return (
    <div
      data-iqac-signature-footer="true"
      className={`mt-auto pt-8 pb-2 px-4 flex items-end justify-between gap-4 text-[11.5px] font-bold ${className}`}
    >
      {labels.map((rawLabel, idx) => {
        const displayLabel = resolveSignatureLabel(rawLabel);
        const sig = resolveSignatureForLabel(rawLabel);
        return (
          <div key={idx} className="text-center flex flex-col items-center justify-end min-w-[110px]">
            {sig ? (
              <img
                src={sig.dataUrl}
                alt={`${displayLabel} signature`}
                className="h-[34px] max-w-[130px] object-contain mb-0.5"
              />
            ) : (
              <div className="h-[24px]" />
            )}
            <span className="whitespace-nowrap">{displayLabel}</span>
            {sig?.signerName && (
              <span className="text-[9.5px] font-normal text-black leading-tight">{sig.signerName}</span>
            )}
            {sig?.showDate && (
              <span className="text-[8.5px] font-normal text-black leading-tight">
                {new Date(sig.updatedAt || Date.now()).toLocaleDateString('en-GB')}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
};
