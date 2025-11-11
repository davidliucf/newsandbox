interface SchemaEditorProps {
  value: string;
  onChange: (value: string) => void;
}

export default function SchemaEditor({ value, onChange }: SchemaEditorProps) {
  return (
    <div className="flex-1 bg-[#fffbf5] border-r border-[#ebd5c1] flex flex-col overflow-hidden">
      <div className="px-4 py-3 border-b border-[#ebd5c1] bg-[#fef7ed]">
        <h2 className="text-sm font-semibold text-[#52100080]">
          Schema Editor (TypeScript)
        </h2>
      </div>
      <div className="flex-1 overflow-hidden">
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Write your TypeScript schema..."
          className="w-full h-full p-4 font-mono text-sm resize-none bg-[#fffbf5] text-[#521000] placeholder:text-[#52100080] focus:outline-none focus:ring-2 focus:ring-[#ff4801] focus:ring-inset"
          spellCheck={false}
        />
      </div>
    </div>
  );
}
