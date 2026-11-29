import React, { useState } from 'react';
import { Model } from 'survey-core';
import { Survey } from 'survey-react-ui';
import "survey-core/survey-core.min.css";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { CheckCircle, AlertCircle } from 'lucide-react';

// Remove theme import for now


export default function PesquisaPage() {
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();

  // SUBSTITUA ESTE JSON PELO SEU JSON DO SURVEYJS
  const surveyJson = {"locale": "pt-br",
      "pages": [
        {
          "name": "page1",
          "title": "Orçamento Colaborativo",
          "description": "Prevista no § 2.º do Artigo 165 da Constituição Federal e no artigo 4.º da Lei Complementar n.º 101/2000 (Lei de Responsabilidade Fiscal), a Lei de Diretrizes Orçamentárias – LDO, é uma das peças de planejamento orçamentário, constantes no ordenamento jurídico para a organização do Estado brasileiro.",
          "elements": [
            {
              "type": "text",
              "name": "question1",
              "title": "Informe seu Nome"
            },
            {
              "type": "text",
              "name": "question2",
              "title": "Qual o seu melhor e-mail?",
              "inputType": "email"
            }
          ]
        },
        {
          "name": "page2",
          "elements": [
            {
              "type": "checkbox",
              "name": "question3",
              "title": "Áreas de ação da Administração Pública",
              "choices": [
                {
                  "value": "Item 1",
                  "text": "Assistência Social"
                },
                {
                  "value": "Item 2",
                  "text": "Comunicação"
                },
                {
                  "value": "Item 3",
                  "text": "Desenvolvimento Sustentável"
                },
                {
                  "value": "Item 4",
                  "text": "Saúde"
                },
                {
                  "value": "Item 5",
                  "text": "Educação"
                },
                {
                  "value": "Item 6",
                  "text": "Agricultura"
                },
                {
                  "value": "Item 7",
                  "text": "Cultura"
                },
                {
                  "value": "Item 8",
                  "text": "Esporte e Lazer"
                }
              ],
              "showSelectAllItem": true,
              "selectAllText": "Selecionar todos"
            }
          ]
        },
        {
          "name": "page3",
          "elements": [
            {
              "type": "dropdown",
              "name": "question4",
              "title": "Escolha o Ano",
              "choices": [
                {
                  "value": "Item 1",
                  "text": "2026"
                },
                {
                  "value": "Item 2",
                  "text": "2025"
                }
              ]
            }
          ]
        },
        {
          "name": "page4",
          "elements": [
            {
              "type": "comment",
              "name": "question5",
              "title": "Sugestão Adicional"
            }
          ]
        }
      ],
      "headerView": "advanced"
  };


  // Criar o modelo da pesquisa
  const survey = new Model(surveyJson);
  
  // Configure basic styling without external theme
  
  // Configurações adicionais de estilo
  survey.showProgressBar = "bottom";
  survey.progressBarType = "questions";
  survey.showQuestionNumbers = "off";

  const handleSurveyComplete = async (sender: any) => {
    setIsSubmitting(true);
    
    try {
      const response = await fetch('/api/public/pesquisas/respostas', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          respostas: sender.data,
          data_submissao: new Date().toISOString(),
          ip_address: 'usuario_publico' // Você pode capturar o IP real se necessário
        }),
      });

      if (response.ok) {
        setIsSubmitted(true);
        toast({
          title: "Pesquisa enviada com sucesso!",
          description: "Obrigado por sua participação.",
        });
      } else {
        throw new Error('Erro ao enviar pesquisa');
      }
    } catch (error) {
      console.error('Erro ao enviar pesquisa:', error);
      toast({
        title: "Erro ao enviar pesquisa",
        description: "Tente novamente em alguns instantes.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Configurar o evento de completar a pesquisa
  survey.onComplete.add(handleSurveyComplete);

  if (isSubmitted) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        <Card className="text-center">
          <CardHeader>
            <div className="flex justify-center mb-4">
              <CheckCircle className="h-16 w-16 text-green-500" />
            </div>
            <CardTitle className="text-2xl text-green-700">
              Pesquisa Enviada com Sucesso!
            </CardTitle>
            <CardDescription className="text-lg">
              Obrigado por sua participação. Sua opinião é muito importante para nós.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button 
              onClick={() => window.location.href = '/'}
              className="mt-4"
            >
              Voltar ao Início
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <div className="mb-8 rounded-2xl px-6 py-8 text-center text-white shadow-sm sm:px-10" style={{ background: 'var(--public-hero-gradient)' }}>
        <h1 className="text-3xl font-bold mb-4">
          Pesquisa de Opinião Pública
        </h1>
        <p className="text-lg text-white/90 max-w-2xl mx-auto">
          Sua participação é fundamental para melhorarmos os serviços da Câmara Municipal. 
          A pesquisa é anônima e leva apenas alguns minutos para ser respondida.
        </p>
      </div>

      <Card>
        <CardContent className="p-6">
          {isSubmitting && (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
              <div className="bg-white p-6 rounded-lg shadow-lg text-center">
                <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full mx-auto mb-4"></div>
                <p>Enviando sua pesquisa...</p>
              </div>
            </div>
          )}
          
          {/* Container com estilos customizados para o SurveyJS */}
          <div className="survey-container">
            <Survey 
              model={survey}
            />
          </div>
          
          <style>{`
            .survey-container .sv_main {
              background-color: transparent !important;
              border: none !important;
              font-family: Inter, system-ui, sans-serif !important;
            }
            
            .survey-container .sv_body {
              padding: 0 !important;
            }
            
            .survey-container .sv_header {
              background-color: #f8fafc !important;
              border-radius: 8px !important;
              padding: 1.5rem !important;
              margin-bottom: 1.5rem !important;
              border: 1px solid #e2e8f0 !important;
            }
            
            .survey-container .sv_q {
              background-color: #ffffff !important;
              border: 1px solid #e2e8f0 !important;
              border-radius: 8px !important;
              padding: 1.5rem !important;
              margin-bottom: 1rem !important;
              box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.1) !important;
            }
            
            .survey-container .sv_qstn {
              margin: 0 !important;
            }
            
            .survey-container .sv_qstn .sv_q_title {
              font-weight: 600 !important;
              color: #1f2937 !important;
              font-size: 1rem !important;
              margin-bottom: 0.75rem !important;
              line-height: 1.5 !important;
            }
            
            .survey-container input[type="text"],
            .survey-container input[type="email"],
            .survey-container textarea {
              border: 1px solid #d1d5db !important;
              border-radius: 6px !important;
              padding: 0.75rem !important;
              font-size: 0.875rem !important;
              transition: border-color 0.15s ease-in-out !important;
              width: 100% !important;
              background-color: #ffffff !important;
            }
            
            .survey-container input[type="text"]:focus,
            .survey-container input[type="email"]:focus,
            .survey-container textarea:focus {
              border-color: #169E58 !important;
              outline: none !important;
              box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.1) !important;
            }
            
            .survey-container .sv_qcbc {
              margin-bottom: 0.5rem !important;
              display: flex !important;
              align-items: center !important;
            }
            
            .survey-container .sv_q_radiogroup_label,
            .survey-container .sv_q_checkbox_label {
              font-size: 0.875rem !important;
              color: #374151 !important;
              margin-left: 0.5rem !important;
              cursor: pointer !important;
            }
            
            .survey-container input[type="radio"],
            .survey-container input[type="checkbox"] {
              margin-right: 0.5rem !important;
              transform: scale(1.1) !important;
            }
            
            .survey-container .sv_complete_btn {
              background-color: #0B663C !important;
              color: white !important;
              border: none !important;
              border-radius: 6px !important;
              padding: 0.75rem 1.5rem !important;
              font-weight: 600 !important;
              font-size: 0.875rem !important;
              cursor: pointer !important;
              transition: background-color 0.15s ease-in-out !important;
              margin-top: 1rem !important;
            }
            
            .survey-container .sv_complete_btn:hover {
              background-color: #084d2e !important;
            }
            
            .survey-container .sv_progress {
              background-color: #f3f4f6 !important;
              border-radius: 9999px !important;
              height: 8px !important;
              margin: 1rem 0 !important;
              overflow: hidden !important;
            }
            
            .survey-container .sv_progress_bar {
              background-color: #0B663C !important;
              border-radius: 9999px !important;
              height: 100% !important;
              transition: width 0.3s ease !important;
            }
            
            .survey-container .sv_q_rating {
              display: flex !important;
              gap: 0.5rem !important;
              margin-top: 0.5rem !important;
            }
            
            .survey-container .sv_q_rating input[type="radio"] {
              display: none !important;
            }
            
            .survey-container .sv_q_rating label {
              background-color: #f3f4f6 !important;
              border: 1px solid #d1d5db !important;
              border-radius: 6px !important;
              padding: 0.5rem 1rem !important;
              cursor: pointer !important;
              transition: all 0.15s ease-in-out !important;
              font-size: 0.875rem !important;
            }
            
            .survey-container .sv_q_rating label:hover {
              background-color: #e5e7eb !important;
            }
            
            .survey-container .sv_q_rating input:checked + label {
              background-color: #0B663C !important;
              color: white !important;
              border-color: #169E58 !important;
            }
          `}</style>
        </CardContent>
      </Card>

      <div className="mt-8 text-center text-sm text-gray-500">
        <p>
          <AlertCircle className="inline h-4 w-4 mr-1" />
          Suas informações são tratadas com total confidencialidade conforme nossa política de privacidade.
        </p>
      </div>
    </div>
  );
}