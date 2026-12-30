@echo off
start "Backend" cmd /k "cd /d %~dp0backend && call venv\Scripts\activate && uvicorn main:app --reload"
start "Frontend" cmd /k "cd /d %~dp0frontend && npm run dev"