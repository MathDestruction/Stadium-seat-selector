'use client';

import dynamic from 'next/dynamic';

const StadiumExperience = dynamic(
  () => import('@/components/StadiumExperience').then((m) => m.StadiumExperience),
  {
    ssr: false,
    loading: () => (
      <main className="flex h-screen w-screen items-center justify-center bg-[#cfe3f5] text-[#16202a]">
        <div className="glass-panel rounded-2xl px-6 py-4 text-center">
          <h1 className="text-lg font-semibold">Cape Town Stadium</h1>
          <p className="text-sm text-[#4c5d6e]">Loading 3D stadium experience…</p>
        </div>
      </main>
    ),
  }
);

export default function HomePage() {
  return <StadiumExperience />;
}
