import React, { useState } from 'react';
import { Upload, Search, Loader } from 'lucide-react';
import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';

const formatApiError = (err) => {
  if (err.response) {
    return err.response.data?.detail || `Server error: ${err.response.status} ${err.response.statusText}`;
  }
  if (err.code === 'ERR_NETWORK' || err.message.includes('Network Error')) {
    return `Network error: cannot connect to backend at ${API_BASE_URL}. Please start backend server and verify port.`;
  }
  return err.message || 'An error occurred during analysis.';
};

export default function SyllabusUploader({ onAnalyzeSuccess, loading, setLoading }) {
  const [file, setFile] = useState(null);
  const [targetRole, setTargetRole] = useState('');
  const [error, setError] = useState('');

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
    }
  };

  const handleAnalyze = async () => {
    if (!file) {
      setError('Please upload a syllabus file first.');
      return;
    }
    setError('');
    setLoading(true);

    try {
      const selectedRole = targetRole.trim() || 'Software Engineer';

      // Step 1: Upload Syllabus
      const formData = new FormData();
      formData.append('file', file);
      await axios.post(`${API_BASE_URL}/upload`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      // Step 2: Trigger Analysis with Role
      const analysisData = new FormData();
      analysisData.append('query', selectedRole);
      const result = await axios.post(`${API_BASE_URL}/analyze`, analysisData);
      
      onAnalyzeSuccess(result.data);
    } catch (err) {
      setError(formatApiError(err));
      onAnalyzeSuccess(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto mt-12">
      <div className="bg-slate-800 rounded-2xl shadow-xl overflow-hidden border border-slate-700">
        <div className="p-8">
          <h2 className="text-3xl font-extrabold text-white mb-2 text-center">AI Curriculum Gap Analyzer</h2>
          <p className="text-slate-400 text-center mb-8">Compare academic curriculum with real-time industry demands.</p>

          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">Target Job Role</label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Search size={18} className="text-slate-500" />
                </div>
                <input
                  type="text"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  className="bg-slate-900 border border-slate-700 text-white rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full pl-10 p-3 outline-none transition-colors"
                  placeholder="Software Engineer"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">Upload Syllabus (PDF or TXT)</label>
              <div className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-slate-600 border-dashed rounded-lg hover:border-slate-500 transition-colors bg-slate-900/50 relative">
                <div className="space-y-1 text-center">
                  <Upload className="mx-auto h-12 w-12 text-slate-400" />
                  <div className="flex text-sm text-slate-400 justify-center">
                    <label className="relative cursor-pointer bg-transparent rounded-md font-medium text-blue-400 hover:text-blue-300 focus-within:outline-none">
                      <span>{file ? file.name : 'Upload a file'}</span>
                      <input type="file" className="sr-only" onChange={handleFileChange} accept=".pdf,.txt" />
                    </label>
                    {!file && <p className="pl-1">or drag and drop</p>}
                  </div>
                  <p className="text-xs text-slate-500">PDF, TXT up to 10MB</p>
                </div>
              </div>
            </div>

            {error && (
              <div className="bg-red-900/40 border border-red-800 text-red-200 px-4 py-3 rounded-lg text-sm">
                {error}
              </div>
            )}

            <button
              onClick={handleAnalyze}
              disabled={loading}
              className="w-full flex justify-center items-center py-4 px-4 border border-transparent rounded-xl shadow-sm text-lg font-bold text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <Loader className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" />
                  Analyzing Curriculum & Scraping Jobs...
                </>
              ) : (
                'Generate Insights'
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
