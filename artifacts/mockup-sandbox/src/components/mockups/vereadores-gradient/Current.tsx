import { Users } from "lucide-react";
import "./_group.css";

export function Current() {
  return (
    <div className="public-portal text-white py-16" style={{ background: "var(--public-hero-gradient)" }}>
      <div className="max-w-7xl mx-auto px-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-bold mb-4">Vereadores</h1>
            <p className="text-xl text-white opacity-90 max-w-2xl">
              Conheça os representantes eleitos que trabalham em prol do desenvolvimento de nossa cidade. 
              Acompanhe o trabalho dos vereadores e fiscalize o processo legislativo.
            </p>
          </div>
          <div className="hidden lg:block">
            <div className="w-32 h-32 bg-white bg-opacity-20 rounded-full flex items-center justify-center">
              <Users size={64} className="text-white" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
