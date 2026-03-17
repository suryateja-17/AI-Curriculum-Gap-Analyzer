from groq import Groq
from config import settings
import json
import re

def get_groq_client():
    if not settings.GROQ_API_KEY:
        return None
    return Groq(api_key=settings.GROQ_API_KEY)

NOISY_SKILL_TERMS = {
    "team player",
    "precision",
    "discipline",
    "development",
    "engineering",
    "integration",
    "test",
    "complex systems",
    "mechanical engineering",
    "secure mission architecture",
    "mission processor",
    "aviate navigate communicate",
    "cross-functional teamwork",
    "f-15",
    "windows",
    "android",
}

SOFTWARE_SKILL_ALLOWLIST = {
    "python", "java", "javascript", "typescript", "c", "c++", "c#", "go", "ruby", "php", "kotlin", "swift",
    "react", "angular", "vue", "node.js", "node", "express", "next.js", "django", "flask", "spring", ".net",
    "asp.net", "html", "css", "sql", "nosql", "postgresql", "mysql", "mongodb", "redis",
    "docker", "kubernetes", "aws", "azure", "gcp", "terraform", "jenkins", "github actions", "ci/cd",
    "continuous integration", "continuous deployment", "devops", "linux", "git", "rest api", "graphql",
    "microservices", "system design", "object-oriented programming", "data structures", "algorithms",
    "testing", "unit testing", "integration testing", "test automation", "agile", "scrum",
    "software engineering", "cloud computing", "database management", "relational databases",
    "web development", "api design", "mvc", "design patterns", "debugging", "problem solving",
}

SOFTWARE_SKILL_PATTERNS = [
    r"\bapi\b",
    r"\btesting\b",
    r"\btest automation\b",
    r"\bcloud\b",
    r"\bdevops\b",
    r"\bdatabase\b",
    r"\bweb\b",
    r"\bfrontend\b",
    r"\bfront-end\b",
    r"\bbackend\b",
    r"\bback-end\b",
    r"\bfull stack\b",
    r"\bmicroservices?\b",
    r"\barchitecture\b",
    r"\bcontinuous integration\b",
    r"\bcontinuous deployment\b",
    r"\bci/cd\b",
]

SOFTWARE_SKILL_BLOCKLIST = {
    "manufacturing platform development",
    "metal 3d printing",
    "sinter-based additive manufacturing",
    "additive manufacturing",
    "manufacturing",
    "industrial automation",
    "factory automation",
    "robotics",
    "plc",
    "scada",
    "avionics",
    "firmware",
    "embedded systems",
    "embedded computing systems",
    "rtos",
    "automotive",
    "semiconductor manufacturing",
}

ML_SKILL_ALLOWLIST = {
    "machine learning", "deep learning", "neural networks", "convolutional neural networks", "recurrent neural networks",
    "long short term memory", "gated recurrent unit", "tensorflow", "pytorch", "keras", "scikit-learn",
    "python", "sql", "nosql", "statistics", "mathematics", "linear algebra", "probability",
    "data analysis", "data science", "data mining", "data visualization", "predictive modeling",
    "feature engineering", "model deployment", "mlops", "aws", "azure", "gcp", "docker", "kubernetes",
    "hadoop", "apache spark", "big data", "nlp", "computer vision", "time series", "object-oriented programming",
}

ML_SKILL_PATTERNS = [
    r"\bmachine learning\b",
    r"\bdeep learning\b",
    r"\bneural\b",
    r"\bdata\b",
    r"\bmodel\b",
    r"\bstatistics\b",
    r"\bmath",
    r"\bpython\b",
    r"\btensorflow\b",
    r"\bpytorch\b",
    r"\bscikit\b",
    r"\bmlops\b",
    r"\bfeature\b",
]

DATA_SCIENCE_ALLOWLIST = {
    "data science", "data scientist", "statistics", "mathematics", "probability", "python", "r", "sql",
    "nosql", "machine learning", "deep learning", "predictive modeling", "data mining", "data analysis",
    "data analytics", "data visualization", "tableau", "power bi", "pandas", "numpy", "scikit-learn",
    "tensorflow", "pytorch", "big data", "hadoop", "apache spark", "feature engineering", "experimentation",
    "a/b testing", "hypothesis testing", "business intelligence", "object-oriented programming",
}

DATA_SCIENCE_PATTERNS = [
    r"\bdata\b",
    r"\bstatistics\b",
    r"\bmath",
    r"\banalytics\b",
    r"\banalysis\b",
    r"\bvisualization\b",
    r"\bmodel",
    r"\bpython\b",
    r"\bsql\b",
    r"\bmachine learning\b",
]

def is_skill_relevant_for_role(skill: str, target_role: str = "", content_type: str = "general") -> bool:
    normalized = re.sub(r"\s+", " ", skill.strip()).lower()
    if not normalized:
        return False
    if normalized in SOFTWARE_SKILL_BLOCKLIST:
        return False

    if content_type == "syllabus":
        return True

    if target_role.lower() == "software engineer":
        if normalized in SOFTWARE_SKILL_ALLOWLIST:
            return True
        return any(re.search(pattern, normalized) for pattern in SOFTWARE_SKILL_PATTERNS)
    if target_role.lower() == "machine learning engineer":
        if normalized in ML_SKILL_ALLOWLIST:
            return True
        return any(re.search(pattern, normalized) for pattern in ML_SKILL_PATTERNS)
    if target_role.lower() == "data scientist":
        if normalized in DATA_SCIENCE_ALLOWLIST:
            return True
        return any(re.search(pattern, normalized) for pattern in DATA_SCIENCE_PATTERNS)

    return True

def clean_extracted_skills(skills: list[str], target_role: str = "", content_type: str = "general") -> list[str]:
    cleaned = []
    seen = set()
    role_lower = target_role.lower()

    for skill in skills:
        if not skill:
            continue

        normalized = re.sub(r"\s+", " ", str(skill).strip())
        normalized_lower = normalized.lower()

        if normalized_lower in NOISY_SKILL_TERMS:
            continue
        if len(normalized) <= 2:
            continue
        if normalized_lower in seen:
            continue
        if role_lower == "software engineer" and normalized_lower in {
            "semiconductor manufacturing",
            "reliability engineering",
            "embedded computing systems",
            "embedded systems",
            "rtos",
            "augmented reality",
            "virtual reality",
            "neural interface",
            "neuromotor signals",
            "single motor neuron resolution",
            "signal processing",
            "software development",
        }:
            continue
        if not is_skill_relevant_for_role(normalized, target_role=target_role, content_type=content_type):
            continue

        seen.add(normalized_lower)
        cleaned.append(normalized)

    return cleaned

def parse_skill_list_response(response_text: str) -> list[str]:
    response_text = response_text.strip()
    response_text = re.sub(r"^```(?:json)?\s*", "", response_text)
    response_text = re.sub(r"\s*```$", "", response_text)

    try:
        parsed = json.loads(response_text)
        if isinstance(parsed, list):
            return parsed
        if isinstance(parsed, dict) and isinstance(parsed.get("skills"), list):
            return parsed["skills"]
    except json.JSONDecodeError:
        pass

    object_match = re.search(r"\{[\s\S]*\}", response_text)
    if object_match:
        try:
            parsed = json.loads(object_match.group(0))
            if isinstance(parsed, dict) and isinstance(parsed.get("skills"), list):
                return parsed["skills"]
        except json.JSONDecodeError:
            pass

    start = response_text.find("[")
    end = response_text.rfind("]")
    if start != -1 and end != -1 and end > start:
        parsed = json.loads(response_text[start:end + 1])
        if isinstance(parsed, list):
            return parsed

    quoted_items = re.findall(r'"([^"\\]*(?:\\.[^"\\]*)*)"', response_text)
    if quoted_items:
        return [item.encode("utf-8").decode("unicode_escape") for item in quoted_items]

    raise json.JSONDecodeError("No JSON skill payload found", response_text, 0)

def extract_skills_from_text(text: str, target_role: str = "", content_type: str = "general") -> list[str]:
    """
    Extracts a list of technical and soft skills from a text using Groq LLM.
    Returns a normalized list of skill keywords.
    """
    client = get_groq_client()
    if not client:
        # Fallback mechanism if no Groq Key
        return clean_extracted_skills(fallback_skill_extractor(text), target_role=target_role, content_type=content_type)

    target_role_clause = f"target role '{target_role}'" if target_role else "the target role"
    content_focus = (
        "Extract only technical skills, programming languages, frameworks, databases, cloud/devops tools, testing practices, and core software-engineering concepts explicitly taught."
        if content_type == "syllabus"
        else "Extract only software-job-relevant technical skills, programming languages, frameworks, databases, cloud/devops tools, testing practices, and core software-engineering concepts."
    )
        
    prompt = f"""
You are an expert technical recruiter and curriculum analyzer.
Analyze the text for {target_role_clause}.
{content_focus}
Standardize the names (e.g., use "Machine Learning" instead of "ML", "Object-Oriented Programming" instead of "OOP").
Exclude generic soft skills, domain-specific mission jargon, company-specific phrases, product names, military or aerospace terminology, vague nouns, and irrelevant industry terms.
Return ONLY valid JSON in exactly this shape:
{{"skills": ["Skill 1", "Skill 2"]}}
Do not include markdown, comments, prose, or any keys other than "skills".

Text: {text[:4000]}
"""
    try:
        completion = client.chat.completions.create(
            model="llama-3.1-8b-instant",
            messages=[
                {"role": "system", "content": 'Reply with strict JSON only in the shape {"skills": [...]}.'},
                {"role": "user", "content": prompt}
            ],
            temperature=0.0,
            max_tokens=500,
            response_format={"type": "json_object"},
        )
        response_text = completion.choices[0].message.content
        skills = parse_skill_list_response(response_text)
        if isinstance(skills, list):
            normalized_skills = [str(skill).strip() for skill in skills]
            return clean_extracted_skills(normalized_skills, target_role=target_role, content_type=content_type)
        return []
    except Exception as e:
        print(f"Error extracting skills with Groq: {e}")
        return clean_extracted_skills(fallback_skill_extractor(text), target_role=target_role, content_type=content_type)

def fallback_skill_extractor(text: str) -> list[str]:
    """Extremely basic fallback if Groq API fails or is not configured."""
    fallback_skills = [
        "Python", "Java", "C++", "JavaScript", "React", "Node.js", 
        "Machine Learning", "Deep Learning", "TensorFlow", "PyTorch",
        "Docker", "Kubernetes", "AWS", "SQL", "NoSQL", "Git", "System Design",
        "Object-Oriented Programming", "Data Structures", "Algorithms"
    ]
    found = []
    text_lower = text.lower()
    for skill in fallback_skills:
        if skill.lower() in text_lower:
            found.append(skill)
    return found
