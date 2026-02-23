#!/bin/bash
# Lenda Backend Test Runner Script
# Convenient way to run different test suites

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Functions
print_header() {
    echo -e "\n${BLUE}================================${NC}"
    echo -e "${BLUE}$1${NC}"
    echo -e "${BLUE}================================${NC}\n"
}

print_success() {
    echo -e "${GREEN}✓ $1${NC}"
}

print_error() {
    echo -e "${RED}✗ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠ $1${NC}"
}

show_help() {
    echo "Lenda Backend Test Runner"
    echo ""
    echo "Usage: ./run-tests.sh [command]"
    echo ""
    echo "Commands:"
    echo "  all              - Run all tests"
    echo "  api              - Run API layer tests"
    echo "  routes           - Run route integration tests"
    echo "  services         - Run service layer tests"
    echo "  database         - Run database layer tests"
    echo "  integration      - Run integration workflow tests"
    echo "  security         - Run security tests"
    echo "  performance      - Run performance tests"
    echo "  coverage         - Run all tests with coverage report"
    echo "  watch            - Run tests in watch mode"
    echo "  debug            - Run tests in debug mode"
    echo "  help             - Show this help message"
    echo ""
    echo "Examples:"
    echo "  ./run-tests.sh all"
    echo "  ./run-tests.sh coverage"
    echo "  ./run-tests.sh api --verbose"
    echo ""
}

# Main script
if [ $# -eq 0 ]; then
    show_help
    exit 0
fi

COMMAND=$1
shift

case $COMMAND in
    all)
        print_header "Running All Tests"
        npm test
        print_success "All tests completed"
        ;;

    api)
        print_header "Running API Layer Tests"
        npm test -- tests/api/ "$@"
        print_success "API tests completed"
        ;;

    routes)
        print_header "Running Route Integration Tests"
        npm test -- tests/api/routes/ "$@"
        print_success "Route tests completed"
        ;;

    services)
        print_header "Running Service Layer Tests"
        npm test -- tests/services/ "$@"
        print_success "Service tests completed"
        ;;

    database)
        print_header "Running Database Layer Tests"
        npm test -- tests/database/ "$@"
        print_success "Database tests completed"
        ;;

    integration)
        print_header "Running Integration Tests"
        npm test -- tests/integration/ "$@"
        print_success "Integration tests completed"
        ;;

    security)
        print_header "Running Security Tests"
        npm test -- tests/security/ "$@"
        print_success "Security tests completed"
        ;;

    performance)
        print_header "Running Performance Tests"
        npm test -- tests/performance/ --testTimeout=30000 "$@"
        print_success "Performance tests completed"
        ;;

    coverage)
        print_header "Running Tests with Coverage"
        npm test -- --coverage "$@"
        print_success "Coverage report generated"
        echo -e "\n${BLUE}To view the HTML coverage report:${NC}"
        echo "  open coverage/index.html"
        ;;

    watch)
        print_header "Running Tests in Watch Mode"
        npm test -- --watch "$@"
        ;;

    debug)
        print_header "Running Tests in Debug Mode"
        echo -e "${YELLOW}Debug mode started. Open chrome://inspect in Chrome DevTools.${NC}"
        node --inspect-brk node_modules/.bin/jest --runInBand "$@"
        ;;

    help)
        show_help
        ;;

    *)
        print_error "Unknown command: $COMMAND"
        echo ""
        show_help
        exit 1
        ;;
esac

exit 0
