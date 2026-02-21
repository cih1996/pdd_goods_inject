import type { ReactNode } from 'react';

export function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-black text-white selection:bg-neutral-700 font-sans">
       <header className="border-b border-neutral-800 bg-neutral-950/50 backdrop-blur-md sticky top-0 z-50">
          <div className="container mx-auto px-6 h-16 flex items-center justify-between">
            <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-white rounded-full flex items-center justify-center text-black font-bold text-xs">
                    AI
                </div>
                <div className="font-semibold text-lg tracking-tight">Android Injector</div>
            </div>
          </div>
       </header>
       <main className="container mx-auto px-6 py-8">
         {children}
       </main>
    </div>
  );
}
