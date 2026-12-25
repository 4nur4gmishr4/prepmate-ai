import os, tempfile, json
from pathlib import Path
os.environ.update(APP_ENV='test',NODE_ENV='test',RENDER='false',DATABASE_URL='sqlite:///'+os.path.join(os.environ['ROUNDCRAFT_FIXTURE_DIR'],'synthetic.db'),SECRET_KEY='integration-test-fresh-secret-not-production',ALLOWED_ORIGINS='http://127.0.0.1:5173')
for k in ('GEMINI_API_KEY','GROQ_API_KEY','OPENROUTER_API_KEY','CEREBRAS_API_KEY','FIREBASE_SERVICE_ACCOUNT'): os.environ[k]=''
from docx import Document
from app.services import ai_service as ai
from app.main import app
import uvicorn
questions=[{'category':'Technical','text':f'Synthetic practice question {i+1}','sub_prompt':'Explain the reasoning with a concrete example.','time_limit':120} for i in range(5)]
async def get_questions(*args,**kwargs): return questions
async def evaluate(*args,**kwargs): return {'score':80,'feedback':'Synthetic local integration feedback.','strengths':['Specific answer'],'improvements':['Add edge cases']}
async def report(*args,**kwargs): return {'overallAssessment':'Synthetic local integration report.','strengths':[{'title':'Clarity','description':'Good explanation.'}],'improvements':[{'title':'Testing','description':'Describe an edge case.'}],'recommendedActions':[{'title':'Practice','link':'#'}]}
async def review(*args,**kwargs):return {'atsScore':80,'impactScore':75,'brevityScore':70,'latexStructureScore':60,'overallSummary':'Synthetic local resume review.','voiceSummary':'Synthetic review.','strengths':['Clarity'],'weaknesses':[], 'metricsDetected':[], 'allLinksFound':[], 'projects':[], 'recommendedRoles':['Developer'], 'criticalFixes':[]}
async def match(*args,**kwargs): return {'rejectionProbability':25,'matchScore':75,'topRejectionReasons':['Needs more evidence.'],'gapReport':[{'missingSkill':'Testing','importance':'Medium','fixAction':'Give concrete examples.'}],'killRatioVerdict':'Synthetic local role match.'}
async def company(name):return {'company':name,'description':'Synthetic local company guide.','corePhilosophy':[{'title':'Practice','desc':'Explain tradeoffs.','icon':'Brain'}],'targetedScenarios':[{'title':'API design','category':'Technical','time':'10 mins','desc':'Discuss input validation.'}]}
ai.generate_interview_questions=get_questions;ai.evaluate_answer=evaluate;ai.generate_session_feedback=report;ai.analyze_resume=review;ai.analyze_job_match=match;ai.generate_company_prep=company
# No real providers; these fixtures are deterministic synthetic data.
doc=Document();doc.add_paragraph('Synthetic Candidate — Python, TypeScript, SQL and API development.');doc.save(os.path.join(os.environ['ROUNDCRAFT_FIXTURE_DIR'],'roundcraft-synthetic-resume.docx'))
uvicorn.run(app,host='127.0.0.1',port=8765,log_level='warning')
