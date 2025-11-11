interface ResultDisplayProps {
  result: string;
}

export default function ResultDisplay({ result }: ResultDisplayProps) {
  if (!result) {
    return null;
  }

  return (
    <div className="flex-1 p-4 overflow-y-auto">
      <pre className="bg-[#fef7ed] border border-[#ebd5c1] rounded p-3 text-xs overflow-x-auto text-[#521000]">
        {result}
      </pre>
    </div>
  );
}
