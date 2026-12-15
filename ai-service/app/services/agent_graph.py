"""A bounded supervisor/product workflow with request-local state."""

import logging
from collections.abc import Awaitable, Callable
from typing import Any, Literal, TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.graph.state import CompiledStateGraph
from pydantic import BaseModel, ConfigDict

from app.schemas.chat import ChatResponse, Exchange
from app.services.product_tools import ProductTools

logger = logging.getLogger(__name__)


class ProductTask(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: Literal["search_products", "get_product_details", "check_stock"]
    arguments: dict[str, Any]


class AgentState(TypedDict, total=False):
    message: str
    history: list[Exchange]
    task: ProductTask
    product_result: ChatResponse
    response: ChatResponse


def build_graph(
    decide: Callable[[str, list[Exchange]], Awaitable[ChatResponse | ProductTask]],
    tools: ProductTools,
) -> CompiledStateGraph[AgentState, None, AgentState, AgentState]:
    async def supervisor(state: AgentState) -> AgentState:
        if "product_result" in state:
            logger.info("Supervisor returning validated product result")
            return {"response": state["product_result"]}
        decision = await decide(state["message"], state["history"])
        if isinstance(decision, ProductTask):
            logger.info("Supervisor routed to Product Agent (%s)", decision.name)
            return {"task": decision}
        logger.info("Supervisor returning direct response")
        return {"response": decision}

    async def product_agent(state: AgentState) -> AgentState:
        task = state["task"]
        logger.info("Product Agent executing %s", task.name)
        result = await tools.tools[task.name].ainvoke(task.arguments)
        return {"product_result": ChatResponse.model_validate(result)}

    def route(state: AgentState) -> str:
        return END if "response" in state else "product_agent"

    graph = StateGraph(AgentState)
    graph.add_node("supervisor", supervisor)
    graph.add_node("product_agent", product_agent)
    graph.add_edge(START, "supervisor")
    graph.add_conditional_edges("supervisor", route, {END: END, "product_agent": "product_agent"})
    graph.add_edge("product_agent", "supervisor")
    return graph.compile()
