import React from 'react';
import {Youtube, Eye} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious} from '@/components/ui/carousel';
import './_group.css';
const Link = ({href,children}: {href:string;children:React.ReactNode}) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
export function Current(){return (
      <section className="py-12 px-4 bg-gradient-to-br from-blue-50 to-indigo-100">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">

            {/* Coluna Esquerda - Redes Sociais (1/3 do espaço) */}
            <div className="lg:col-span-1 space-y-2">              

              {/* Instagram */}
              <div 
                className="bg-white rounded-lg shadow-sm p-4 hover:shadow-md transition-all duration-300 cursor-pointer group"
                onClick={() => window.open('https://www.instagram.com/camaramunicipaldeespinosa/', '_blank')}
              >
                <div className="flex items-center space-x-3">
                  <div className="w-12 h-12 bg-gradient-to-br from-pink-500 to-orange-400 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform duration-300">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="white">
                      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.40s-.644-1.44-1.439-1.44z"/>
                    </svg>
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-gray-800 group-hover:text-pink-600 transition-colors">
                      Instagram
                    </h3>
                    <p className="text-gray-600 text-xs mb-1">
                      Siga nossa página
                    </p>                    
                  </div>
                  <div className="w-6 h-6 bg-pink-100 rounded-full flex items-center justify-center group-hover:bg-pink-200 transition-colors">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" className="text-pink-600">
                      <path d="m9 18 6-6-6-6"/>
                    </svg>
                  </div>
                </div>
              </div>

              {/* Facebook */}
              <div 
                className="bg-white rounded-lg shadow-sm p-4 hover:shadow-md transition-all duration-300 cursor-pointer group"
                onClick={() => window.open('https://www.facebook.com/share/172gBRcpiS/', '_blank')}
              >
                <div className="flex items-center space-x-3">
                  <div className="w-12 h-12 bg-blue-600 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform duration-300">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="white">
                      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                    </svg>
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-gray-800 group-hover:text-blue-600 transition-colors">
                      Facebook
                    </h3>
                    <p className="text-gray-600 text-xs mb-1">
                      Curta nossa página
                    </p>                    
                  </div>
                  <div className="w-6 h-6 bg-blue-100 rounded-full flex items-center justify-center group-hover:bg-blue-200 transition-colors">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" className="text-blue-600">
                      <path d="m9 18 6-6-6-6"/>
                    </svg>
                  </div>
                </div>
              </div>

              {/* eOuve */}
              <div 
                className="bg-white rounded-lg shadow-sm p-4 hover:shadow-md transition-all duration-300 cursor-pointer group"
                onClick={() => window.open('https://www.youtube.com/@TVC%C3%A2maraMunicipalEsp', '_blank')}
              >
                <div className="flex items-center space-x-3">
                  <div className="w-12 h-12 bg-yellow-500 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform duration-300">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="white" stroke="currentColor" strokeWidth="2">
                      <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/>
                      <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
                      <line x1="12" x2="12" y1="19" y2="22"/>
                      <line x1="8" x2="16" y1="22" y2="22"/>
                    </svg>
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-gray-800 group-hover:text-yellow-600 transition-colors">
                      Youtube
                    </h3>
                    <p className="text-gray-600 text-xs mb-1">
                      Sessões ao vivo
                    </p>                    
                  </div>
                  <div className="w-6 h-6 bg-yellow-100 rounded-full flex items-center justify-center group-hover:bg-yellow-200 transition-colors">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" className="text-yellow-600">
                      <path d="m9 18 6-6-6-6"/>
                    </svg>
                  </div>
                </div>
              </div>
            </div>

            {/* Coluna Direita - Slider de Banners (2/3 do espaço) */}
            <div className="lg:col-span-2 space-y-6">              

              {/* Carousel de Banners */}
              <Carousel
                opts={{ 
                  loop: true
                }}
                className="w-full"
              >
                <CarouselContent>
                  <CarouselItem>
                    <div className="relative bg-gradient-to-r from-red-600 via-pink-600 to-purple-700 rounded-2xl overflow-hidden shadow-xl">
                      <div className="absolute inset-0 bg-gradient-to-br from-transparent to-black/30"></div>
                      <div className="relative p-8 flex items-center justify-between min-h-[280px]">
                        <div className="flex-1 text-white z-10">
                          <div className="inline-block bg-red-500 text-white px-3 py-1 rounded-full text-sm font-bold mb-4 animate-pulse">
                            🔴 AO VIVO
                          </div>
                          <h3 className="text-3xl font-bold mb-3 leading-tight">
                            ACOMPANHE AS<br/>
                            SESSÕES DA CÂMARA
                          </h3>
                          <p className="text-pink-100 mb-4 text-lg">
                            Transmissões ao vivo no YouTube
                          </p>
                          <Button 
                            className="bg-white text-red-700 hover:bg-red-50 font-bold px-6 py-3 rounded-lg transition-all duration-300 hover:scale-105"
                            onClick={() => window.open('https://www.youtube.com/@TVC%C3%A2maraMunicipalEsp', '_blank')}
                          >
                            Assistir Agora 📺
                          </Button>
                        </div>
                        <div className="flex-1 flex justify-end items-center">
                          <div className="w-48 h-48 relative">
                            <div className="absolute inset-0 bg-white/10 rounded-full animate-pulse"></div>
                            <div className="absolute inset-4 bg-white/20 rounded-full flex items-center justify-center">
                              <Youtube className="text-white" size={64} />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </CarouselItem>

                  {/* Banner 2 - Transparência */}
                  <CarouselItem>
                    <div className="relative bg-gradient-to-r from-blue-600 via-indigo-700 to-purple-800 rounded-2xl overflow-hidden shadow-xl">
                      <div className="absolute inset-0 bg-gradient-to-br from-transparent to-black/30"></div>
                      <div className="relative p-8 flex items-center justify-between min-h-[280px]">
                        <div className="flex-1 text-white z-10">
                          <div className="inline-block bg-green-600 text-white px-3 py-1 rounded-full text-sm font-bold mb-4">
                            👁️ TRANSPARÊNCIA TOTAL
                          </div>
                          <h3 className="text-3xl font-bold mb-3 leading-tight">
                            PORTAL DA<br/>
                            TRANSPARÊNCIA
                          </h3>
                          <p className="text-blue-100 mb-4 text-lg">
                            Acesse todas as informações públicas
                          </p>
                          <Link href="https://cmespinosa.cidadesmg.com.br/portaltransparencia/index.xhtml">
                            <Button 
                              className="bg-white text-blue-700 hover:bg-blue-50 font-bold px-6 py-3 rounded-lg transition-all duration-300 hover:scale-105"
                            >
                              Acessar Portal 📊
                            </Button>
                          </Link>
                        </div>
                        <div className="flex-1 flex justify-end items-center">
                          <div className="w-48 h-48 relative">
                            <div className="absolute inset-0 bg-white/10 rounded-full animate-pulse"></div>
                            <div className="absolute inset-4 bg-white/20 rounded-full flex items-center justify-center">
                              <Eye className="text-white" size={64} />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </CarouselItem>

                  {/* Banner 3 - Sessões ao Vivo */}
                  
                </CarouselContent>

                {/* Controles do Carousel */}
                <CarouselPrevious className="left-4 bg-white/90 hover:bg-white text-gray-700" />
                <CarouselNext className="right-4 bg-white/90 hover:bg-white text-gray-700" />

                {/* Indicadores de pontos */}
                <div className="flex justify-center space-x-2 mt-6">
                  <div className="w-2 h-2 bg-white/60 rounded-full"></div>
                  <div className="w-2 h-2 bg-white/60 rounded-full"></div>
                  <div className="w-2 h-2 bg-white/60 rounded-full"></div>
                </div>
              </Carousel>
            </div>
          </div>
        </div>
      </section>

);}
