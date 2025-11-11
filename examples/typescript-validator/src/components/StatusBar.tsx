import type { StatusLine } from '../types';

interface StatusBarProps {
  statusLines: StatusLine[];
}

export default function StatusBar({ statusLines }: StatusBarProps) {
  const getStatusColor = (className: StatusLine['className']) => {
    switch (className) {
      case 'status-success':
        return 'text-[#19e306]';
      case 'status-error':
        return 'text-[#ff4801]';
      case 'status-info':
        return 'text-[#0a95ff]';
      case 'status-neutral':
        return 'text-[#521000]';
      default:
        return 'text-[#521000]';
    }
  };

  return (
    <div className="px-4 py-3 border-b border-[#ebd5c1] bg-[#fef7ed]">
      {statusLines.map((line, index) => (
        <div
          key={index}
          className={`flex items-center gap-2 my-1 text-sm ${getStatusColor(line.className)}`}
        >
          <span className="text-base">{line.icon}</span>
          <span dangerouslySetInnerHTML={{ __html: line.text }} />
        </div>
      ))}
    </div>
  );
}
