import httpx
from config import settings
from datetime import datetime
import asyncio
import re

PREFERRED_JOB_SOURCE = "Adzuna"

ROLE_SYNONYMS = {
    "software engineer": [
        "software engineer",
        "software developer",
        "full stack",
        "backend",
        "front end",
        "frontend",
        "back end",
        "web developer",
        "application developer",
        "backend developer",
        "frontend developer",
        "full stack developer",
    ],
    "machine learning engineer": [
        "machine learning engineer",
        "ml engineer",
        "machine learning",
        "ai engineer",
        "artificial intelligence engineer",
        "mlops engineer",
    ],
    "data scientist": [
        "data scientist",
        "applied scientist",
        "research scientist",
        "machine learning scientist",
        "data science",
    ],
}

ROLE_TITLE_PATTERNS = {
    "software engineer": [
        r"\bsoftware engineer\b",
        r"\bsoftware developer\b",
        r"\bbackend developer\b",
        r"\bbackend engineer\b",
        r"\bfrontend developer\b",
        r"\bfront[- ]end developer\b",
        r"\bfrontend engineer\b",
        r"\bfront[- ]end engineer\b",
        r"\bfull[- ]stack developer\b",
        r"\bfull[- ]stack engineer\b",
        r"\bapplication developer\b",
        r"\bweb developer\b",
        r"\bapi developer\b",
    ],
    "machine learning engineer": [
        r"\bmachine learning engineer\b",
        r"\bml engineer\b",
        r"\bai engineer\b",
        r"\bartificial intelligence engineer\b",
        r"\bmlops engineer\b",
    ],
    "data scientist": [
        r"\bdata scientist\b",
        r"\bapplied scientist\b",
        r"\bresearch scientist\b",
        r"\bmachine learning scientist\b",
    ],
}

GENERIC_EXCLUSION_TERMS = {
    "clearance",
    "radar",
    "avionics",
    "aerospace",
    "defense",
    "defence",
    "f-15",
    "rtos",
    "embedded",
    "firmware",
    "semiconductor",
    "mechanical",
    "neural",
    "signal processing",
    "augmented reality",
    "virtual reality",
    "manufacturing",
    "additive manufacturing",
    "metal 3d printing",
    "3d printing",
    "industrial",
    "factory",
    "automation equipment",
    "plc",
    "scada",
    "robotics",
    "automotive",
}

def normalize_job(job: dict, source: str, title: str, company: str, description: str, location: str, date: str, url: str) -> dict:
    return {
        "source": source,
        "title": title,
        "company": company,
        "description": description,
        "location": location,
        "date": date,
        "url": url,
    }

def is_role_relevant_job(job: dict, query: str) -> bool:
    query_lower = re.sub(r"\s+", " ", query.lower()).strip()
    title = job.get("title", "").lower()
    description = job.get("description", "").lower()
    company = job.get("company", "").lower()
    haystack = f"{title} {description} {company}"

    role_terms = ROLE_SYNONYMS.get(query_lower, [query_lower])
    if not any(term in haystack for term in role_terms):
        return False

    title_patterns = ROLE_TITLE_PATTERNS.get(query_lower)
    if title_patterns and not any(re.search(pattern, title) for pattern in title_patterns):
        return False

    if query_lower == "software engineer":
        if any(term in haystack for term in GENERIC_EXCLUSION_TERMS):
            return False

        software_signals = [
            "api",
            "backend",
            "frontend",
            "full stack",
            "javascript",
            "python",
            "java",
            "react",
            "node",
            "sql",
            "cloud",
            "devops",
            "docker",
            "kubernetes",
            ".net",
            "testing",
        ]
        if not any(signal in haystack for signal in software_signals):
            return False
    elif query_lower == "machine learning engineer":
        exclusion_terms = GENERIC_EXCLUSION_TERMS | {"manufacturing", "plc", "scada", "mechanical", "embedded"}
        if any(term in haystack for term in exclusion_terms):
            return False

        ml_signals = [
            "machine learning",
            "deep learning",
            "python",
            "tensorflow",
            "pytorch",
            "mlops",
            "feature engineering",
            "model",
            "nlp",
            "computer vision",
            "data science",
        ]
        if len(description.strip()) < 200:
            return False
        if not any(signal in description for signal in ml_signals):
            return False
    elif query_lower == "data scientist":
        exclusion_terms = GENERIC_EXCLUSION_TERMS | {"manufacturing", "plc", "scada", "mechanical", "embedded"}
        if any(term in haystack for term in exclusion_terms):
            return False

        ds_signals = [
            "data science",
            "data scientist",
            "statistics",
            "python",
            "sql",
            "machine learning",
            "predictive modeling",
            "analytics",
            "data analysis",
            "experimentation",
            "a/b",
            "visualization",
        ]
        if len(description.strip()) < 200:
            return False
        if not any(signal in description for signal in ds_signals):
            return False

    return True

def filter_jobs_for_role(jobs: list[dict], query: str) -> list[dict]:
    filtered_jobs = [job for job in jobs if is_role_relevant_job(job, query)]
    return filtered_jobs

async def fetch_adzuna_jobs(query: str, limit: int = 10) -> list:
    if not settings.ADZUNA_APP_ID or not settings.ADZUNA_APP_KEY:
        return []
        
    url = f"https://api.adzuna.com/v1/api/jobs/us/search/1"
    params = {
        "app_id": settings.ADZUNA_APP_ID,
        "app_key": settings.ADZUNA_APP_KEY,
        "results_per_page": limit,
        "what": query,
        "content-type": "application/json"
    }
    
    async with httpx.AsyncClient() as client:
        try:
            response = await client.get(url, params=params, timeout=10.0)
            if response.status_code == 200:
                data = response.json()
                results = []
                for job in data.get("results", []):
                    # Adzuna created date format: 2026-03-16T12:00:00Z
                    created_at = job.get("created", datetime.utcnow().isoformat())
                    results.append(normalize_job(
                        job,
                        "Adzuna",
                        job.get("title", ""),
                        job.get("company", {}).get("display_name", "Unknown"),
                        job.get("description", ""),
                        job.get("location", {}).get("display_name", "Unknown"),
                        created_at,
                        job.get("redirect_url", "")
                    ))
                return results
        except Exception as e:
            print(f"Error fetching from Adzuna: {e}")
            return []
    return []

async def fetch_jooble_jobs(query: str, limit: int = 10) -> list:
    if not settings.JOOBLE_API_KEY:
        return []
        
    url = f"https://jooble.org/api/{settings.JOOBLE_API_KEY}"
    body = {
        "keywords": query,
        "location": "United States",
        "resultonpage": limit
    }
    
    async with httpx.AsyncClient() as client:
        try:
            response = await client.post(url, json=body, timeout=10.0)
            if response.status_code == 200:
                data = response.json()
                results = []
                for job in data.get("jobs", []):
                    # Jooble date is updated
                    created_at = job.get("updated", datetime.utcnow().isoformat())
                    results.append(normalize_job(
                        job,
                        "Jooble",
                        job.get("title", ""),
                        job.get("company", "Unknown"),
                        job.get("snippet", ""),
                        job.get("location", "Unknown"),
                        created_at,
                        job.get("link", "")
                    ))
                return results
        except Exception as e:
            print(f"Error fetching from Jooble: {e}")
            return []
    return []

async def fetch_and_normalize_jobs(query: str, limit_per_source: int = 15) -> list:
    """
    Fetches jobs from a preferred source and falls back to another source only if needed.
    """
    adzuna_task = fetch_adzuna_jobs(query, limit=limit_per_source)
    jooble_task = fetch_jooble_jobs(query, limit=limit_per_source)
    
    adzuna_jobs, jooble_jobs = await asyncio.gather(adzuna_task, jooble_task)

    preferred_jobs = filter_jobs_for_role(adzuna_jobs, query)
    fallback_jobs = filter_jobs_for_role(jooble_jobs, query)

    if preferred_jobs:
        return preferred_jobs[:limit_per_source]

    if fallback_jobs:
        return fallback_jobs[:limit_per_source]

    print("Using fallback dummy data because no role-relevant jobs were found from the configured sources.")
    return get_fallback_jobs(query)

def get_fallback_jobs(query: str) -> list:
    # Hackathon safe: Mock dataset to show resilience
    today = datetime.utcnow().isoformat()
    query_lower = query.lower().strip()

    if query_lower == "machine learning engineer":
        return [
            {
                "source": "Fallback",
                "title": "Machine Learning Engineer",
                "company": "ModelForge AI",
                "description": "Looking for Python, Machine Learning, Deep Learning, TensorFlow, PyTorch, MLOps, Docker, Kubernetes, SQL, Data Engineering, and Model Deployment experience.",
                "location": "Remote",
                "date": today,
                "url": "https://example.com/ml-job1"
            },
            {
                "source": "Fallback",
                "title": "Senior Machine Learning Engineer",
                "company": "VisionStack",
                "description": "Required skills: Computer Vision, Statistics, Feature Engineering, Scikit-learn, AWS, Python, Data Pipelines, Experiment Tracking, and CI/CD for ML systems.",
                "location": "New York, NY",
                "date": today,
                "url": "https://example.com/ml-job2"
            }
        ]

    if query_lower == "data scientist":
        return [
            {
                "source": "Fallback",
                "title": "Data Scientist",
                "company": "Insight Labs",
                "description": "Seeking skills in Python, SQL, Statistics, Machine Learning, Data Analysis, Data Visualization, Predictive Modeling, A/B Testing, Pandas, and Scikit-learn.",
                "location": "Remote",
                "date": today,
                "url": "https://example.com/ds-job1"
            },
            {
                "source": "Fallback",
                "title": "Senior Data Scientist",
                "company": "Decision Science Co",
                "description": "Experience required in Mathematics, Probability, Feature Engineering, Big Data, Hadoop, Experimentation, Tableau, Business Intelligence, and Model Evaluation.",
                "location": "San Francisco, CA",
                "date": today,
                "url": "https://example.com/ds-job2"
            }
        ]

    return [
        {
            "source": "Fallback",
            "title": f"Junior {query} Engineer",
            "company": "Tech Innovators Inc",
            "description": "Looking for someone skilled in Python, Machine Learning, TensorFlow, and OOP concepts. Must know Docker and CI/CD.",
            "location": "Remote",
            "date": today,
            "url": "https://example.com/job1"
        },
        {
            "source": "Fallback",
            "title": f"Senior {query} Developer",
            "company": "Datawise Solutions",
            "description": "Required: Deep learning, PyTorch, MLOps, AWS, Kubernetes, and strong System Design skills.",
            "location": "New York, NY",
            "date": today,
            "url": "https://example.com/job2"
        }
    ]
