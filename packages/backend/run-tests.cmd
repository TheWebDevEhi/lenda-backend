@echo off
REM Lenda Backend Test Runner Script (Windows)
REM Convenient way to run different test suites

setlocal enabledelayedexpansion

if "%1"=="" (
    call :show_help
    exit /b 0
)

set COMMAND=%1
shift

if /i "%COMMAND%"=="all" (
    call :print_header "Running All Tests"
    call npm test
    call :print_success "All tests completed"
) else if /i "%COMMAND%"=="api" (
    call :print_header "Running API Layer Tests"
    call npm test -- tests/api/ %*
    call :print_success "API tests completed"
) else if /i "%COMMAND%"=="routes" (
    call :print_header "Running Route Integration Tests"
    call npm test -- tests/api/routes/ %*
    call :print_success "Route tests completed"
) else if /i "%COMMAND%"=="services" (
    call :print_header "Running Service Layer Tests"
    call npm test -- tests/services/ %*
    call :print_success "Service tests completed"
) else if /i "%COMMAND%"=="database" (
    call :print_header "Running Database Layer Tests"
    call npm test -- tests/database/ %*
    call :print_success "Database tests completed"
) else if /i "%COMMAND%"=="integration" (
    call :print_header "Running Integration Tests"
    call npm test -- tests/integration/ %*
    call :print_success "Integration tests completed"
) else if /i "%COMMAND%"=="security" (
    call :print_header "Running Security Tests"
    call npm test -- tests/security/ %*
    call :print_success "Security tests completed"
) else if /i "%COMMAND%"=="performance" (
    call :print_header "Running Performance Tests"
    call npm test -- tests/performance/ --testTimeout=30000 %*
    call :print_success "Performance tests completed"
) else if /i "%COMMAND%"=="coverage" (
    call :print_header "Running Tests with Coverage"
    call npm test -- --coverage %*
    call :print_success "Coverage report generated"
    echo.
    echo To view the HTML coverage report:
    echo   start coverage\index.html
) else if /i "%COMMAND%"=="watch" (
    call :print_header "Running Tests in Watch Mode"
    call npm test -- --watch %*
) else if /i "%COMMAND%"=="debug" (
    call :print_header "Running Tests in Debug Mode"
    echo Debug mode started. Open chrome://inspect in Chrome DevTools.
    node --inspect-brk node_modules\.bin\jest --runInBand %*
) else if /i "%COMMAND%"=="help" (
    call :show_help
) else (
    echo Unknown command: %COMMAND%
    echo.
    call :show_help
    exit /b 1
)

exit /b 0

:show_help
echo Lenda Backend Test Runner
echo.
echo Usage: run-tests.cmd [command]
echo.
echo Commands:
echo   all              - Run all tests
echo   api              - Run API layer tests
echo   routes           - Run route integration tests
echo   services         - Run service layer tests
echo   database         - Run database layer tests
echo   integration      - Run integration workflow tests
echo   security         - Run security tests
echo   performance      - Run performance tests
echo   coverage         - Run all tests with coverage report
echo   watch            - Run tests in watch mode
echo   debug            - Run tests in debug mode
echo   help             - Show this help message
echo.
echo Examples:
echo   run-tests.cmd all
echo   run-tests.cmd coverage
echo   run-tests.cmd api --verbose
echo.
exit /b 0

:print_header
echo.
echo ================================
echo %~1
echo ================================
echo.
exit /b 0

:print_success
echo [OK] %~1
exit /b 0
