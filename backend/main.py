import asyncio
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from config import settings
from services.pdf_parser import extract_text_from_file
from services.jobs_api import fetch_and_normalize_jobs, get_fallback_jobs
from services.llm_extractor import extract_skills_from_text
from services.analyzer import analyze_gap

app = FastAPI(title="AI Curriculum Gap Analyzer API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory store for demonstration purposes
current_analysis_state = {}

@app.get("/")
def read_root():
    return {"status": "ok", "message": "AI Curriculum Gap Analyzer API is running"}

@app.post("/upload")
async def upload_syllabus(file: UploadFile = File(...)):
    """Upload and parse a syllabus file (PDF or TXT)"""
    try:
        content = await file.read()
        text = extract_text_from_file(content, file.filename)
        
        # Save explicitly in state
        current_analysis_state["raw_text"] = text
        
        # Also extract skills right away
        syllabus_skills = extract_skills_from_text(text, content_type="syllabus")
        current_analysis_state["syllabus_skills"] = syllabus_skills
        
        return {"filename": file.filename, "extracted_skills": syllabus_skills}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.get("/jobs")
async def get_jobs(query: str = "Software Engineer"):
    """Fetch recent job postings"""
    try:
        jobs = await fetch_and_normalize_jobs(query)
        current_analysis_state["latest_jobs"] = jobs
        return {"jobs": jobs, "count": len(jobs)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/analyze")
async def run_analysis(query: str = Form("Software Engineer")):
    """Run end-to-end skill matching and gap analysis"""
    if "syllabus_skills" not in current_analysis_state:
        raise HTTPException(status_code=400, detail="No syllabus uploaded yet.")
        
    syllabus_skills = current_analysis_state["syllabus_skills"]
    
    # Fetch jobs
    jobs = await fetch_and_normalize_jobs(query)
    current_analysis_state["latest_jobs"] = jobs
    
    # Extract skills for each job using LLM (Parallel execution for speed)
    async def extract_for_job(job):
        skills = extract_skills_from_text(job.get("description", ""))
        return job["url"], skills
        
    # Running extraction sequentially in demo to avoid rate limits, unless it's a fallback
    all_extracted_job_skills = {}
    for job in jobs[:10]: # Limit to 10 for speed and rate limits
        all_extracted_job_skills[job["url"]] = extract_skills_from_text(
            job.get("description", ""),
            target_role=query,
            content_type="job"
        )
        
    valid_jobs = [job for job in jobs[:10] if all_extracted_job_skills.get(job["url"])]
    if len(valid_jobs) < 2:
        fallback_jobs = get_fallback_jobs(query)
        all_extracted_job_skills = {
            job["url"]: extract_skills_from_text(
                job.get("description", ""),
                target_role=query,
                content_type="job"
            )
            for job in fallback_jobs
        }
        valid_jobs = [job for job in fallback_jobs if all_extracted_job_skills.get(job["url"])]

    # Analyze Gap
    results = analyze_gap(syllabus_skills, valid_jobs, all_extracted_job_skills)
    response_payload = {
        "targetRole": query,
        "gap_analysis": results,
        "jobs_analyzed": len(valid_jobs),
        "syllabus_skills": syllabus_skills,
        "api_status": {
            "groq_configured": bool(settings.GROQ_API_KEY),
            "adzuna_configured": bool(settings.ADZUNA_APP_ID and settings.ADZUNA_APP_KEY),
            "jooble_configured": bool(settings.JOOBLE_API_KEY),
        },
        **results,
    }
    current_analysis_state["results"] = response_payload
    
    return response_payload

@app.get("/results")
def get_results():
    """Retrieve stored insights"""
    if "results" not in current_analysis_state:
         raise HTTPException(status_code=404, detail="No analysis results available.")
    return current_analysis_state["results"]

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
