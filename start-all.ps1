# OptiFactory AI - Single-Command Local Startup (Windows PowerShell)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting OptiFactory AI services..." -ForegroundColor Cyan

# 1. Start Python FastAPI AI Service (Port 8000)
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root\ai-service'; .venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000"

# 2. Start Node.js Express Backend (Port 5000)
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root\backend'; npm start"

# 3. Start React Vite Frontend (Port 5173)
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root\frontend'; npm run dev"

Write-Host ""
Write-Host "All 3 services launched in separate terminal windows:" -ForegroundColor Green
Write-Host "  - Frontend UI:    http://localhost:5173"
Write-Host "  - Backend API:    http://localhost:5000/api/health"
Write-Host "  - AI Service API: http://127.0.0.1:8000/docs"
Write-Host ""
Write-Host "Demo Login: manager@optifactory.ai / OptiDemo2026!" -ForegroundColor Yellow
